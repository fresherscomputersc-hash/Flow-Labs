const { createClient } = require('@supabase/supabase-js');
const { BloomError, choice, digest, duration, equal, giftPayload, hashPin, invalid, newSlug, object, only, pinValue, randomToken, slugValue, text, tokenValue, verifyPin } = require('./_lib/bloom-validation');
const { NEW_BUCKET, createUpload, mediaObjects, removeMedia, signRecordMedia } = require('./_lib/bloom-media');
const { RECIPIENT_FIELDS, checked, fail, fields, gate, gateMetadata, ipOf, rateLimit, rpc, sender } = require('./_lib/bloom-service');
const inbox = require('./_lib/bloom-inbox');

const MAX_BODY = 8192;
const ORIGIN = 'https://theflowlabs.online';
const MEDIA_FIELDS = ['photo', 'photo_2', 'audio', 'voice_note'];
const GIFT_GATE = 'id,slug,garden_id,reveal_at,expires_at,burned_at,burn_access_hash,revoked_at,pin_hash,pin_hint';

function supabaseUrl() {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
}

function getSupabase() {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

function parseBody(req) {
  if (req.method !== 'POST' || req.body == null && !Number(req.headers['content-length'])) return {};
  const mime = req.headers['content-type'];
  if (mime && !/^application\/json(?:\s*;|$)/i.test(mime)) throw new BloomError(415, 'invalid_request', 'Use a JSON request body.');
  if (Number(req.headers['content-length']) > MAX_BODY) throw new BloomError(413, 'invalid_request', 'Bloom request is too large.');
  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > MAX_BODY) throw new BloomError(413, 'invalid_request', 'Bloom request is too large.');
    try { body = JSON.parse(body); } catch { invalid('Invalid JSON request.'); }
  } else if (body && Buffer.byteLength(JSON.stringify(body)) > MAX_BODY) {
    throw new BloomError(413, 'invalid_request', 'Bloom request is too large.');
  }
  return object(body);
}

async function prepareUpload(ctx) {
  only(ctx.body, ['slug', 'files']);
  return createUpload(ctx.db, newSlug(ctx.body.slug), ctx.body.files);
}

function requestedPaths(body, slug) {
  if (body.media_paths == null) return {};
  const paths = object(body.media_paths);
  const entries = Object.entries(paths);
  if (!entries.length) return {};
  if (!body.uploadGrant) invalid('Prepare a signed upload before attaching media.');
  for (const [kind, path] of entries) {
    if (!MEDIA_FIELDS.includes(kind) || typeof path !== 'string' || !path.startsWith(`${slug}/`)
      || !(new RegExp(`^[a-f0-9]{32}/${kind}\\.[a-z0-9]{2,4}$`)).test(path.slice(slug.length + 1))) invalid('Invalid media path.');
  }
  return { requested_paths: paths };
}

async function createGift(ctx) {
  const { body } = ctx;
  const payload = giftPayload(body, ctx.now());
  const paths = requestedPaths(body, payload.slug);
  const statusToken = randomToken();
  const senderId = await sender(ctx);
  const result = await rpc(ctx.db, 'bloom_create_share', {
    p_payload: {
      ...payload,
      ...paths,
      expiry_days: duration(body.expiry_option),
      sender_id: senderId,
      pin_hash: await hashPin(pinValue(body.pin)),
      view_token: digest(statusToken),
    },
    p_upload: body.uploadGrant == null ? null : digest(body.uploadGrant),
    p_garden: body.garden_slug ?? null,
    p_invite: body.invite_token == null ? null : digest(body.invite_token),
  });
  return { ...result, view_token: statusToken, bookmarked: Boolean(senderId) };
}

async function getGate(db, slug) {
  const share = await checked(db.from('bloom_shares').select(GIFT_GATE).eq('slug', slug).maybeSingle());
  if (!share) fail('not_found');
  const garden = share.garden_id == null ? null : await checked(db.from('bloom_gardens').select('reveal_at,expires_at,revoked_at')
    .eq('id', share.garden_id).maybeSingle());
  if (share.garden_id != null && !garden) fail('unavailable');
  return { share, garden };
}

async function read(ctx) {
  const slug = slugValue(ctx.url.searchParams.get('slug'));
  const { share, garden } = await getGate(ctx.db, slug);
  const state = gate(share, ctx.now(), garden)
    || (share.burned_at || share.burn_access_hash ? 'unavailable' : share.pin_hash ? 'locked' : 'ready');
  return { state, ...gateMetadata(share, garden), ...(state === 'locked' ? { pin_hint: share.pin_hint } : {}) };
}

async function open(ctx) {
  const { body, db } = ctx;
  only(body, ['slug', 'pin', 'access_token']);
  const slug = slugValue(body.slug);
  const resume = body.access_token != null;
  const token = resume ? tokenValue(body.access_token) : randomToken();
  if (resume && body.pin != null) invalid('Use the opening token or PIN, not both.');
  let pinHash = null;
  if (!resume) {
    const { share, garden } = await getGate(db, slug);
    const blocked = gate(share, ctx.now(), garden) || (share.burned_at || share.burn_access_hash ? 'unavailable' : null);
    if (blocked) fail(blocked, gateMetadata(share, garden));
    if (share.pin_hash) {
      await rateLimit(db, 'pin-slug', slug, 20, 900);
      await rateLimit(db, 'pin-ip', `${slug}:${ctx.ip}`, 8, 900);
      const pin = /^[0-9a-f]{64}$/.test(share.pin_hash) ? text(body.pin, 12, 'PIN') : pinValue(body.pin);
      if (!await verifyPin(share.pin_hash, slug, pin)) fail('incorrect_pin');
      pinHash = share.pin_hash;
    } else if (body.pin != null) {
      pinValue(body.pin);
    }
  }
  const result = await rpc(db, 'bloom_open', { p_slug: slug, p_token: digest(token), p_resume: resume, p_checked_pin: pinHash });
  const record = result.record;
  const media = await signRecordMedia(db, record, ctx.supabaseUrl(), ctx.now());
  return { record: { ...fields(record, RECIPIENT_FIELDS), ...media }, access_token: token };
}

function complete(operation) {
  return async ({ body, db }) => {
    only(body, operation === 'react' ? ['slug', 'access_token', 'emoji', 'replyNote'] : ['slug', 'access_token']);
    return rpc(db, 'bloom_complete', {
      p_slug: slugValue(body.slug),
      p_token: digest(tokenValue(body.access_token)),
      p_operation: operation,
      p_emoji: operation === 'react' ? choice(body.emoji, ['❤️', '✨', '🥹', '🌸'], 'reaction') : null,
      p_note: operation === 'react' ? text(body.replyNote, 160, 'reply note') : null,
    });
  };
}

async function cleanup(ctx) {
  const { db } = ctx;
  const [rows, batches] = await Promise.all([
    rpc(db, 'bloom_cleanup_candidates'),
    checked(db.from('bloom_upload_batches').select('slug,token_hash,assets').is('used_at', null)
      .lt('expires_at', new Date(+ctx.now() - 30 * 60 * 1000).toISOString()).order('expires_at').limit(100)),
  ]);
  let cleaned = 0;
  let errors = 0;
  for (const row of rows) {
    if (!await removeMedia(db, mediaObjects(row, ctx.supabaseUrl()))) { errors++; continue; }
    await checked(db.from('bloom_shares').update({
      media_cleaned_at: ctx.now().toISOString(),
      ...(row.burn_claimed_at && !row.burned_at ? { burned_at: ctx.now().toISOString() } : {}),
      media_assets: row.media_assets ? {} : null,
      photo_url: null, photo_url_2: null, voice_note_url: null, audio_url: null,
      custom_note: null, message_phrase: null, message_language: null, pin_hash: null, pin_hint: null,
    }).eq('id', row.id).is('media_cleaned_at', null));
    cleaned++;
  }
  for (const batch of batches) {
    const objects = mediaObjects({ slug: batch.slug, media_assets: batch.assets }).map((item) => ({ path: item.path, bucket: NEW_BUCKET }));
    if (!await removeMedia(db, objects)) { errors++; continue; }
    await checked(db.from('bloom_upload_batches').delete().eq('token_hash', batch.token_hash).is('used_at', null));
    cleaned++;
  }
  await rpc(db, 'bloom_cleanup_records');
  return { cleaned, errors };
}

const finish = complete('finish');
const react = complete('react');
const actions = new Map([
  ['prepare-upload', ['POST', prepareUpload, 20]],
  ['create', ['POST', createGift, 25]],
  ['read', ['GET', read, 300]],
  ['open', ['POST', open, 100]],
  ['unlock', ['POST', open, 100, 'open']],
  ['finish', ['POST', finish, 150]],
  ['burn', ['POST', finish, 150, 'finish']],
  ['react', ['POST', react, 100]],
  ['status', ['GET, POST', inbox.status, 120]],
  ['sender-claim', ['POST', inbox.senderClaim, 30]],
  ['sender-list', ['GET', inbox.senderList, 120]],
  ['sender-manage', ['POST', inbox.senderManage, 60]],
  ['garden-create', ['POST', inbox.gardenCreate, 15]],
  ['garden-view', ['GET', inbox.gardenView, 120]],
  ['garden-invite', ['POST', inbox.gardenInvite, 100]],
  ['garden-manage', ['POST', inbox.gardenManage, 60]],
  ['preview', ['GET', () => ({ title: 'A Bloom for you', description: 'A digital flower, made to be opened.' })]],
  ['cleanup', ['GET, POST', cleanup]],
]);

function createHandler(deps = {}) {
  return async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    function reply(status, data) {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    }

    let action;
    try {
      const url = new URL(req.url, ORIGIN);
      action = url.searchParams.get('action');
      const route = actions.get(action);
      if (!route) return reply(404, { error: 'Unknown Bloom action.', code: 'not_found' });
      const [methods, handler, limit, namespace = action] = route;
      if (!methods.split(', ').includes(req.method)) {
        res.setHeader('Allow', methods);
        return reply(405, { error: 'Method not allowed.', code: 'method_not_allowed' });
      }
      if (action === 'preview') return reply(200, handler());
      if (action === 'cleanup') {
        const secret = process.env.CRON_SECRET;
        if (!secret || !equal(req.headers.authorization, `Bearer ${secret}`)) fail('unauthorized');
      }
      const body = parseBody(req);
      const db = (deps.getSupabase || getSupabase)();
      if (!db) return reply(503, { error: 'Bloom is temporarily unavailable.', code: 'service_unavailable' });
      const ip = ipOf(req);
      if (limit) await rateLimit(db, namespace, ip, limit, 60);
      const result = await handler({ req, db, url, body, ip, now: deps.now || (() => new Date()), supabaseUrl: deps.supabaseUrl || supabaseUrl });
      return reply(action === 'cleanup' && result.errors ? 503 : 200, result);
    } catch (error) {
      if (error instanceof BloomError) {
        if (error.status === 429) res.setHeader('Retry-After', '60');
        return reply(error.status, { ...error.details, code: error.code, error: error.message });
      }
      if (actions.has(action)) console.warn('[bloom] request failed', action);
      return reply(500, { error: 'Bloom is temporarily unavailable.', code: 'server_error' });
    }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
