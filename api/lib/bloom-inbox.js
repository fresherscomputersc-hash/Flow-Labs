const { choice, digest, duration, invalid, newSlug, only, randomToken, schedule, slugValue, text, tokenValue, equal } = require('./bloom-validation');
const { SHARE_SUMMARY, GARDEN_SUMMARY, fail, fields, checked, rpc, sender, gardenBySlug, authorizedHost, gate } = require('./bloom-service');

const REACTIONS = 'id,emoji,reply_note,created_at';
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const DB_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/;

function decodeCursor(value) {
  if (!value) return null;
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(value)) invalid('Invalid inbox cursor.');
  const [created, id, ...rest] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  if (rest.length || !UUID.test(id || '') || !DB_DATE.test(created) || !Number.isFinite(Date.parse(created))) invalid('Invalid inbox cursor.');
  return { created, id };
}

async function status(ctx) {
  if (ctx.req.method === 'POST') only(ctx.body, ['token']);
  const token = tokenValue(ctx.req.method === 'POST' ? ctx.body.token : ctx.url.searchParams.get('token'), true);
  if (ctx.req.method === 'GET' && token.length !== 32) invalid('Send new Bloom tokens in the request body.');
  const share = await checked(ctx.db.from('bloom_shares').select(SHARE_SUMMARY)
    .eq('view_token', token.length === 32 ? token : digest(token)).maybeSingle());
  if (!share) fail('not_found');
  const reactions = await checked(ctx.db.from('bloom_reactions').select(REACTIONS).eq('share_id', share.id)
    .order('created_at', { ascending: false }).limit(20));
  return { share, reactions };
}

async function senderClaim(ctx) {
  only(ctx.body, ['token']);
  const token = tokenValue(ctx.body.token);
  const id = await sender(ctx, true);
  const share = await checked(ctx.db.from('bloom_shares').update({ sender_id: id })
    .eq('view_token', digest(token)).is('sender_id', null).not('media_assets', 'is', null)
    .select(SHARE_SUMMARY).maybeSingle());
  if (!share) fail('not_found');
  return { bookmarked: true, share: fields(share, SHARE_SUMMARY) };
}

async function senderList(ctx) {
  const id = await sender(ctx, true);
  const cursor = decodeCursor(ctx.url.searchParams.get('cursor'));
  let query = ctx.db.from('bloom_shares').select(`${SHARE_SUMMARY},bloom_reactions(${REACTIONS})`)
    .eq('sender_id', id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(21)
    .order('created_at', { referencedTable: 'bloom_reactions', ascending: false }).limit(20, { referencedTable: 'bloom_reactions' });
  if (cursor) query = query.or(`created_at.lt.${cursor.created},and(created_at.eq.${cursor.created},id.lt.${cursor.id})`);
  const [rows, gardens] = await Promise.all([
    checked(query),
    cursor ? [] : checked(ctx.db.from('bloom_gardens').select(GARDEN_SUMMARY).eq('sender_id', id)
      .order('created_at', { ascending: false }).limit(50)),
  ]);
  const items = rows.slice(0, 20);
  const last = items.at(-1);
  return {
    shares: items.map(({ bloom_reactions: reactions, ...share }) => ({ ...share, reactions })),
    gardens,
    next_cursor: rows.length > 20 ? Buffer.from(`${last.created_at}|${last.id}`).toString('base64url') : null,
  };
}

async function senderManage(ctx) {
  const { body } = ctx;
  only(body, ['slug', 'operation', 'expiry_option']);
  const slug = slugValue(body.slug);
  const operation = choice(body.operation, ['extend', 'revoke'], 'sender operation');
  if (operation === 'revoke' && body.expiry_option != null) invalid('Expiry applies only to extension.');
  const result = await rpc(ctx.db, 'bloom_sender_manage', {
    p_slug: slug,
    p_sender: await sender(ctx, true),
    p_operation: operation,
    p_days: operation === 'extend' ? duration(body.expiry_option) : null,
  });
  return { share: fields(result.share, SHARE_SUMMARY) };
}

async function gardenCreate(ctx) {
  const { body, db } = ctx;
  only(body, ['slug', 'title', 'recipient_name', 'reveal_at', 'expiry_option']);
  const invite = randomToken();
  const host = randomToken();
  const { data, error } = await db.from('bloom_gardens').insert({
    slug: newSlug(body.slug),
    title: text(body.title, 80, 'garden title'),
    recipient_name: text(body.recipient_name, 40, 'recipient name'),
    ...schedule(body, ctx.now(), true),
    sender_id: await sender(ctx),
    host_hash: digest(host),
    invite_hash: digest(invite),
  }).select(GARDEN_SUMMARY).single();
  if (error?.code === '23505') fail('slug_unavailable');
  if (error) throw error;
  return { garden: data, invite_token: invite, host_token: host };
}

function accepting(garden, now) {
  return Boolean(garden.reveal_at && Date.parse(garden.reveal_at) > +now && Date.parse(garden.expires_at) > +now && !garden.closed_at && !garden.revoked_at);
}

async function gardenInvite(ctx) {
  only(ctx.body, ['slug', 'invite_token']);
  const slug = slugValue(ctx.body.slug);
  const token = tokenValue(ctx.body.invite_token);
  const garden = await checked(ctx.db.from('bloom_gardens').select('slug,reveal_at,expires_at,invite_hash,closed_at,revoked_at')
    .eq('slug', slug).maybeSingle());
  if (!garden || !equal(garden.invite_hash, digest(token)) || !accepting(garden, ctx.now())) fail('invite_unavailable');
  return { garden: { slug, reveal_at: garden.reveal_at, accepting: true } };
}

async function gardenView(ctx) {
  const slug = slugValue(ctx.url.searchParams.get('slug'));
  const garden = await gardenBySlug(ctx.db, slug, GARDEN_SUMMARY);
  const now = ctx.now();
  const state = gate(garden, now) || 'ready';
  if (state !== 'ready') return { state, garden: fields(garden, 'slug,reveal_at,expires_at'), blooms: [] };
  const blooms = await checked(ctx.db.from('bloom_shares').select('slug').eq('garden_id', garden.id)
    .is('revoked_at', null).is('burned_at', null).is('burn_access_hash', null).gt('expires_at', now.toISOString())
    .or(`reveal_at.is.null,reveal_at.lte.${now.toISOString()}`).order('created_at').limit(30));
  return { state, garden: fields(garden, 'id,slug,title,recipient_name,reveal_at,expires_at'), blooms };
}

async function gardenManage(ctx) {
  const { body, db } = ctx;
  only(body, ['slug', 'operation', 'host_token', 'contribution_slug']);
  const slug = slugValue(body.slug);
  const operation = choice(body.operation, ['status', 'close', 'revoke', 'rotate_invite', 'remove'], 'garden operation');
  if (operation !== 'remove' && body.contribution_slug != null) invalid('Contribution slug applies only to removal.');
  const host = body.host_token == null ? null : tokenValue(body.host_token);
  const garden = await gardenBySlug(db, slug);
  if (!authorizedHost(garden, host, await sender(ctx))) fail('not_found');

  if (operation === 'status') {
    const blooms = await checked(db.from('bloom_shares').select(SHARE_SUMMARY)
      .eq('garden_id', garden.id).order('created_at').limit(30));
    return { garden: fields(garden, GARDEN_SUMMARY), blooms };
  }
  if (operation === 'remove') {
    const removed = await checked(db.from('bloom_shares').update({ revoked_at: ctx.now().toISOString() })
      .eq('garden_id', garden.id).eq('slug', slugValue(body.contribution_slug)).is('revoked_at', null).select('slug').maybeSingle());
    if (!removed) fail('not_found');
    return { garden: fields(garden, GARDEN_SUMMARY) };
  }
  if (operation === 'close' && garden.closed_at || operation === 'revoke' && garden.revoked_at) {
    return { garden: fields(garden, GARDEN_SUMMARY) };
  }
  const now = ctx.now();
  let update;
  let invite;
  if (operation === 'rotate_invite') {
    if (!accepting(garden, now)) fail('invite_unavailable');
    invite = randomToken();
    update = { invite_hash: digest(invite) };
  } else {
    update = { [operation === 'revoke' ? 'revoked_at' : 'closed_at']: now.toISOString() };
  }
  let query = db.from('bloom_gardens').update(update).eq('id', garden.id).is('revoked_at', null);
  if (operation !== 'revoke') query = query.is('closed_at', null).gt('reveal_at', now.toISOString());
  const updated = await checked(query.select(GARDEN_SUMMARY).maybeSingle());
  if (!updated) fail('invite_unavailable');
  return { garden: updated, ...(invite ? { invite_token: invite } : {}) };
}

module.exports = { status, senderClaim, senderList, senderManage, gardenCreate, gardenInvite, gardenView, gardenManage };
