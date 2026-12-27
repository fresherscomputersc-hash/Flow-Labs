const crypto = require('node:crypto');
const { promisify } = require('node:util');

const DAY = 86400000;
const DURATIONS = Object.freeze({ '24h': 1, '48h': 2, '7d': 7, '30d': 30 });
const scrypt = promisify(crypto.scrypt);

class BloomError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

function invalid(message) {
  throw new BloomError(400, 'invalid_request', message);
}

function object(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Expected a JSON object.');
  return value;
}

function only(input, keys) {
  if (Object.keys(object(input)).some((key) => !keys.includes(key))) invalid('Unexpected request field.');
}

function text(value, max, field) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value) || /[\uD800-\uDFFF]/u.test(value)) {
    invalid(`Invalid ${field}.`);
  }
  return value.trim() || null;
}

function choice(value, choices, field) {
  if (!choices.includes(value)) invalid(`Invalid ${field}.`);
  return value;
}

function slugValue(value) {
  // Keep existing 8-character links compatible while new UIs generate longer random slugs.
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(value)) invalid('Invalid slug.');
  return value;
}

function newSlug(value) {
  const slug = slugValue(value);
  if (slug.length < 8) invalid('Invalid slug.');
  return slug;
}

function tokenValue(value, legacy = false) {
  if (typeof value !== 'string' || !(legacy ? /^(?:[0-9a-f]{32}|[0-9a-f]{64})$/ : /^[0-9a-f]{64}$/).test(value)) invalid('Invalid token.');
  return value;
}

function pinValue(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4,12}$/.test(value)) invalid('PIN must be 4–12 digits.');
  return value;
}

function randomToken() {
  return crypto.randomBytes(32).toString('hex');
}

function digest(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function equal(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function hashPin(pin) {
  if (!pin) return null;
  const salt = crypto.randomBytes(16).toString('hex');
  const result = await scrypt(pin, salt, 32);
  return `scrypt:${salt}:${result.toString('hex')}`;
}

async function verifyPin(stored, slug, pin) {
  if (!stored) return true;
  if (!pin) return false;
  if (/^[0-9a-f]{64}$/.test(stored)) return equal(stored, digest(`${slug}:${pin}`));
  if (!/^scrypt:[0-9a-f]{32}:[0-9a-f]{64}$/.test(stored)) return false;
  const [, salt, expected] = stored.split(':');
  return equal(expected, (await scrypt(pin, salt, 32)).toString('hex'));
}

function parseUtc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)) invalid('Invalid reveal date. Use a UTC timestamp.');
  const parsed = new Date(value);
  if (!Number.isFinite(+parsed) || parsed.toISOString() !== (value.includes('.') ? value : value.replace('Z', '.000Z'))) invalid('Invalid reveal date.');
  return parsed;
}

function duration(option) {
  const key = choice(option ?? '30d', Object.keys(DURATIONS), 'expiry option');
  return DURATIONS[key];
}

function schedule(body, now, required = false) {
  const reveal = body.reveal_at == null ? null : parseUtc(body.reveal_at);
  if ((required && !reveal) || (reveal && (+reveal <= +now || +reveal > +now + 365 * DAY))) invalid('Reveal must be in the future and within one year.');
  return { reveal_at: reveal?.toISOString() ?? null, expires_at: new Date(+(reveal ?? now) + duration(body.expiry_option) * DAY).toISOString() };
}

function language(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 35) invalid('Invalid message language.');
  try { return Intl.getCanonicalLocales(value)[0]; } catch { invalid('Invalid message language.'); }
}

function giftPayload(body, now) {
  only(body, ['slug', 'flower_type', 'message_type', 'animation_style', 'theme', 'arrangement', 'photo_subject', 'pixel_style', 'recipient_name', 'sender_name', 'custom_note', 'message_phrase', 'message_language', 'uploadGrant', 'media_paths', 'audio_preset', 'reveal_at', 'expiry_option', 'burn_after_read', 'pin', 'pin_hint', 'garden_slug', 'invite_token']);
  const slug = newSlug(body.slug);
  const messageType = choice(body.message_type, ['love', 'sorry', 'miss_you', 'thank_you', 'birthday', 'congrats', 'anniversary', 'get_well', 'custom'], 'message preset');
  const phrase = text(body.message_phrase, 160, 'message phrase');
  if (messageType === 'custom' && !phrase) invalid('Enter a custom message phrase.');
  if (body.burn_after_read != null && typeof body.burn_after_read !== 'boolean') invalid('Invalid burn setting.');
  const pin = pinValue(body.pin);
  const hint = text(body.pin_hint, 80, 'PIN hint');
  if (hint && !pin) invalid('Set a PIN before adding a hint.');
  if (body.garden_slug != null || body.invite_token != null) {
    slugValue(body.garden_slug);
    tokenValue(body.invite_token);
    if (body.reveal_at != null || body.expiry_option != null || body.burn_after_read || pin) invalid('Garden gifts inherit the garden settings.');
  }
  if (body.uploadGrant != null) tokenValue(body.uploadGrant);
  return {
    slug,
    flower_type: choice(body.flower_type, ['rose', 'sunflower', 'lotus', 'sakura'], 'flower'),
    message_type: messageType,
    animation_style: choice(body.animation_style ?? 'botanical', ['botanical', 'typographic', 'constellation', 'ascii_heart', 'ascii_letter', 'ascii_portrait', 'classic_rose'], 'animation style'),
    theme: choice(body.theme ?? 'default', ['default', 'midnight_velvet', 'gold_leaf', 'aurora', 'obsidian_ink'], 'theme'),
    arrangement: choice(body.arrangement ?? 'single', ['single', 'bouquet'], 'arrangement'),
    photo_subject: choice(body.photo_subject ?? 'portrait', ['portrait', 'eye'], 'photo subject'),
    pixel_style: choice(body.pixel_style ?? (body.photo_subject === 'eye' ? 'braille' : 'halftone'), ['halftone', 'braille', 'mosaic', 'ascii'], 'pixel style'),
    recipient_name: text(body.recipient_name, 40, 'recipient name'),
    sender_name: text(body.sender_name, 40, 'sender name'),
    custom_note: text(body.custom_note, 160, 'note'),
    message_phrase: phrase,
    message_language: language(body.message_language) ?? (phrase ? 'en' : null),
    audio_preset: choice(body.audio_preset === undefined ? 'velvet_pad' : body.audio_preset, [null, 'velvet_pad', 'celestial_chime', 'sakura_drone'], 'audio preset'),
    burn_after_read: body.burn_after_read ?? false,
    pin_hint: hint,
    ...schedule(body, now),
  };
}

module.exports = { BloomError, invalid, only, object, text, choice, slugValue, newSlug, tokenValue, pinValue, randomToken, digest, equal, hashPin, verifyPin, schedule, duration, giftPayload };
