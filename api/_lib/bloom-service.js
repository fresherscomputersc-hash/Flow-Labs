const { isIP } = require('node:net');
const { BloomError, digest, equal } = require('./bloom-validation');

const SHARE_SUMMARY = 'id,slug,flower_type,arrangement,recipient_name,opened_at,finished_at,burned_at,revoked_at,expires_at,reveal_at,burn_after_read,created_at,garden_id';
const GARDEN_SUMMARY = 'id,slug,title,recipient_name,reveal_at,expires_at,revoked_at,closed_at,created_at';
const RECIPIENT_FIELDS = 'id,slug,flower_type,message_type,animation_style,theme,arrangement,photo_subject,pixel_style,recipient_name,sender_name,custom_note,message_phrase,message_language,audio_preset,reveal_at,expires_at,burn_after_read,created_at';

const errors = {
  not_found: [404, 'This Bloom could not be found.'],
  unauthorized: [401, 'Sign in to continue.'],
  scheduled: [403, 'This Bloom is not ready to open yet.'],
  expired: [410, 'This Bloom has expired.'],
  unavailable: [410, 'This Bloom is no longer available.'],
  access_expired: [403, 'This opening session is no longer available.'],
  incorrect_pin: [403, 'Enter the correct PIN to open this Bloom.'],
  rate_limited: [429, 'Too many requests. Please try again later.'],
  invalid_request: [400, 'Invalid Bloom settings.'],
  upload_unavailable: [409, 'Prepare a new upload for this gift.'],
  upload_incomplete: [409, 'Finish uploading the selected media before creating your gift.'],
  slug_unavailable: [409, 'Create a new Bloom link and try again.'],
  invite_unavailable: [410, 'This garden invite is no longer accepting gifts.'],
  garden_full: [409, 'This garden has reached its contribution limit.'],
  extend_unavailable: [409, 'This gift cannot be extended to that date.'],
};

function fail(code, details) {
  const [status, message] = errors[code] || [500, 'Bloom is temporarily unavailable.'];
  throw new BloomError(status, errors[code] ? code : 'server_error', message, details);
}

function fields(record, keys) {
  return Object.fromEntries(keys.split(',').map((key) => [key, record[key] ?? null]));
}

async function checked(result) {
  const { data, error } = await result;
  if (error) throw error;
  return data;
}

async function rpc(db, name, params = {}) {
  const data = await checked(db.rpc(name, params));
  if (data?.code) fail(data.code);
  return data;
}

function ipOf(req) {
  const header = process.env.VERCEL === '1' ? (req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for']) : null;
  const value = typeof header === 'string' ? header.split(',')[0].trim() : req.socket?.remoteAddress;
  return value && isIP(value) ? value : 'unknown';
}

async function rateLimit(db, namespace, subject, max, seconds) {
  const allowed = await rpc(db, 'bloom_rate', { p_key: `${namespace}:${digest(subject)}`, p_limit: max, p_seconds: seconds });
  if (allowed !== true) fail('rate_limited');
}

async function sender(ctx, required = false) {
  const authorization = ctx.req.headers.authorization;
  if (!authorization && !required) return null;
  if (typeof authorization !== 'string' || authorization.length > 8192) fail('unauthorized');
  const match = /^Bearer ([\w.-]+)$/.exec(authorization);
  if (!match) fail('unauthorized');
  const { data, error } = await ctx.db.auth.getUser(match[1]);
  if (error || !data?.user?.id || !data.user.email || !data.user.email_confirmed_at) fail('unauthorized');
  return data.user.id;
}

async function gardenBySlug(db, slug, select = '*') {
  const garden = await checked(db.from('bloom_gardens').select(select).eq('slug', slug).maybeSingle());
  if (!garden) fail('not_found');
  return garden;
}

function authorizedHost(garden, hostToken, senderId) {
  return Boolean((hostToken && equal(garden.host_hash, digest(hostToken))) || (senderId && garden.sender_id === senderId));
}

function gate(row, now, garden = null) {
  if (row.revoked_at || garden?.revoked_at) return 'unavailable';
  if (Date.parse(row.expires_at) <= +now || Date.parse(garden?.expires_at) <= +now) return 'expired';
  if (Date.parse(row.reveal_at) > +now || Date.parse(garden?.reveal_at) > +now) return 'scheduled';
  return null;
}

function gateMetadata(row, garden = null) {
  return {
    reveal_at: [row.reveal_at, garden?.reveal_at].filter(Boolean).sort().at(-1) || null,
    expires_at: [row.expires_at, garden?.expires_at].filter(Boolean).sort()[0] || null,
  };
}

module.exports = { SHARE_SUMMARY, GARDEN_SUMMARY, RECIPIENT_FIELDS, fail, fields, checked, rpc, ipOf, rateLimit, sender, gardenBySlug, authorizedHost, gate, gateMetadata };
