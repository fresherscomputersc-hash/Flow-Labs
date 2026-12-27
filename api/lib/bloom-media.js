const { invalid, only, digest, randomToken, BloomError } = require('./bloom-validation');

const NEW_BUCKET = 'bloom-private-assets';
const LEGACY_BUCKET = 'bloom-assets';
const SLOTS = { photo: 'photo_url', photo_2: 'photo_url_2', audio: 'audio_url', voice_note: 'voice_note_url' };
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const AUDIO_TYPES = { 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' };
const MIB = 1024 * 1024;

function uploadManifest(slug, files, folder) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 4) invalid('Provide one to four media files.');
  const manifest = {};
  for (const file of files) {
    only(file, ['kind', 'mime', 'size']);
    const { kind: slot, size } = file;
    if (typeof slot !== 'string' || !Object.hasOwn(SLOTS, slot) || Object.hasOwn(manifest, slot)) invalid('Invalid or repeated media slot.');
    const isPhoto = slot.startsWith('photo');
    const types = isPhoto ? PHOTO_TYPES : AUDIO_TYPES;
    const type = typeof file.mime === 'string' && file.mime.length <= 80
      ? file.mime.toLowerCase().split(';')[0].trim() : '';
    if (!Object.hasOwn(types, type) || !Number.isInteger(size) || size < 1 || size > (isPhoto ? 5 : 10) * MIB) invalid(`Invalid ${slot} file type or size.`);
    manifest[slot] = { path: `${slug}/${folder}/${slot}.${types[type]}`, content_type: type, size };
  }
  return manifest;
}

async function createUpload(supabase, slug, files) {
  const secret = randomToken();
  const batch = uploadManifest(slug, files, randomToken().slice(0, 32));
  const { error } = await supabase.from('bloom_upload_batches').insert({ token_hash: digest(secret), slug, assets: batch });
  if (error) throw error;
  const uploads = await Promise.all(Object.entries(batch).map(async ([slot, file]) => {
    const { data, error: signError } = await supabase.storage.from(NEW_BUCKET).createSignedUploadUrl(file.path, { upsert: false });
    if (signError || !data?.token) throw new BloomError(503, 'upload_unavailable', 'Could not prepare the media upload.');
    return { kind: slot, path: file.path, token: data.token, mime: file.content_type };
  }));
  return { uploadGrant: secret, bucket: NEW_BUCKET, uploads };
}

function legacyPath(value, slug, supabaseUrl) {
  if (typeof value !== 'string' || value.length > 512 || !supabaseUrl) return null;
  try {
    const url = new URL(value);
    if (url.origin !== new URL(supabaseUrl).origin || url.username || url.password || url.search || url.hash) return null;
    const parts = url.pathname.split('/');
    if (parts.length !== 8 || parts.slice(1, 6).join('/') !== `storage/v1/object/public/${LEGACY_BUCKET}` || decodeURIComponent(parts[6]) !== slug) return null;
    const file = decodeURIComponent(parts[7]);
    if (!/^[A-Za-z0-9_-]{1,48}\.(?:jpe?g|png|webp|mp3|wav|m4a|mp4|webm|ogg)$/i.test(file)) return null;
    return `${slug}/${file}`;
  } catch {
    return null;
  }
}

function mediaObjects(record, url) {
  const objects = [];
  for (const [slot, field] of Object.entries(SLOTS)) {
    if (record.media_assets) {
      const path = record.media_assets[slot]?.path;
      const pattern = new RegExp(`^[a-f0-9]{32}/${slot}\\.[a-z0-9]{2,4}$`);
      if (typeof path === 'string' && path.startsWith(`${record.slug}/`) && pattern.test(path.slice(record.slug.length + 1))) {
        objects.push({ field, path, bucket: NEW_BUCKET });
      }
    } else {
      const path = legacyPath(record[field], record.slug, url);
      if (path) objects.push({ field, path, bucket: LEGACY_BUCKET });
    }
  }
  return objects;
}

async function signRecordMedia(supabase, record, url, now) {
  const media = Object.fromEntries(Object.values(SLOTS).map((field) => [field, null]));
  const ttl = Math.min(90, Math.floor((Date.parse(record.expires_at) - +now) / 1000));
  if (!(ttl > 0)) return media;
  await Promise.all(mediaObjects(record, url).map(async ({ field, path, bucket }) => {
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, ttl);
    media[field] = data?.signedUrl ?? null;
  }));
  return media;
}

async function removeMedia(supabase, objects) {
  for (const bucket of [NEW_BUCKET, LEGACY_BUCKET]) {
    const paths = [...new Set(objects.filter((obj) => obj.bucket === bucket).map((obj) => obj.path))];
    if (paths.length) {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) return false;
    }
  }
  return true;
}

module.exports = { NEW_BUCKET, createUpload, legacyPath, mediaObjects, signRecordMedia, removeMedia };
