const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

function getSupabase() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

const ALLOWED_EMOJIS = new Set(['❤️', '✨', '🥹', '🌸']);
const MAX_LIFETIME_MS = 3 * 24 * 60 * 60 * 1000; // 3 days max

function clampExpiresAt(raw) {
  const now = Date.now();
  const maxMs = now + MAX_LIFETIME_MS;
  const parsed = raw ? Date.parse(raw) : maxMs;
  if (!Number.isFinite(parsed) || parsed <= now) return new Date(maxMs).toISOString();
  return new Date(Math.min(parsed, maxMs)).toISOString();
}

async function handleCreate(req, res, supabase) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const body = parseBody(req);
  const slug = String(body.slug || '').trim().slice(0, 32);
  if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
    return sendJson(res, 400, { error: 'Invalid slug' });
  }

  const rawPin = body.pin ? String(body.pin).trim().slice(0, 12) : '';
  const pinHash = rawPin
    ? crypto.createHash('sha256').update(`${slug}:${rawPin}`).digest('hex')
    : null;
  const viewToken = crypto.randomBytes(16).toString('hex');

  const payload = {
    slug,
    flower_type: body.flower_type,
    message_type: body.message_type,
    animation_style: body.animation_style,
    theme: body.theme || 'default',
    recipient_name: body.recipient_name ? String(body.recipient_name).trim().slice(0, 40) : null,
    sender_name: body.sender_name ? String(body.sender_name).trim().slice(0, 40) : null,
    custom_note: body.custom_note ? String(body.custom_note).trim().slice(0, 160) : null,
    photo_url: body.photo_url || null,
    photo_url_2: body.photo_url_2 || null,
    audio_url: body.audio_url || null,
    audio_preset: body.audio_url ? null : body.audio_preset || 'velvet_pad',
    voice_note_url: body.voice_note_url || null,
    reveal_at: body.reveal_at || null,
    burn_after_read: Boolean(body.burn_after_read),
    pin_hash: pinHash,
    pin_hint: pinHash && body.pin_hint ? String(body.pin_hint).trim().slice(0, 80) : null,
    view_token: viewToken,
    garden_id: body.garden_id || null,
    expires_at: clampExpiresAt(body.expires_at),
  };

  const { error } = await supabase.from('bloom_shares').insert(payload);
  if (error) return sendJson(res, 400, { error: error.message });

  return sendJson(res, 200, {
    slug,
    view_token: viewToken,
    expires_at: payload.expires_at,
  });
}

async function handleUnlock(req, res, supabase) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const body = parseBody(req);
  const slug = String(body.slug || '').trim().slice(0, 32);
  const pin = String(body.pin || '').trim().slice(0, 12);
  if (!slug || !pin) return sendJson(res, 400, { error: 'Slug and PIN are required' });

  const { data, error } = await supabase
    .from('bloom_shares')
    .select(
      'id, slug, flower_type, message_type, animation_style, theme, recipient_name, sender_name, custom_note, photo_url, photo_url_2, audio_url, audio_preset, voice_note_url, reveal_at, burn_after_read, pin_hash, pin_hint, expires_at, created_at'
    )
    .eq('slug', slug)
    .maybeSingle();

  if (error || !data) return sendJson(res, 404, { error: 'Bloom not found' });

  if (data.pin_hash) {
    const attempt = crypto.createHash('sha256').update(`${slug}:${pin}`).digest('hex');
    const a = Buffer.from(attempt, 'hex');
    const b = Buffer.from(data.pin_hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return sendJson(res, 403, { error: 'Incorrect PIN or date' });
    }
  }

  const { pin_hash: _omit, ...safeRecord } = data;
  return sendJson(res, 200, { record: safeRecord });
}

async function handleBurn(req, res, supabase) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const body = parseBody(req);
  const slug = String(body.slug || '').trim().slice(0, 32);
  if (!slug) return sendJson(res, 400, { error: 'Missing slug' });

  const { data: row, error: fetchErr } = await supabase
    .from('bloom_shares')
    .select('id, slug, burn_after_read')
    .eq('slug', slug)
    .maybeSingle();

  if (fetchErr || !row) return sendJson(res, 404, { error: 'Not found' });
  if (!row.burn_after_read) {
    return sendJson(res, 403, { error: 'Bloom is not marked burn-after-read' });
  }

  const { data: files } = await supabase.storage.from('bloom-assets').list(row.slug, { limit: 50 });
  if (files && files.length > 0) {
    await supabase.storage.from('bloom-assets').remove(files.map((f) => `${row.slug}/${f.name}`));
  }
  await supabase.from('bloom_shares').delete().eq('id', row.id);
  return sendJson(res, 200, { burned: true });
}

async function handleReact(req, res, supabase) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const body = parseBody(req);
  const slug = String(body.slug || '').trim().slice(0, 32);
  const emoji = ALLOWED_EMOJIS.has(body.emoji) ? body.emoji : '❤️';
  const replyNote = body.replyNote ? String(body.replyNote).trim().slice(0, 160) : null;
  if (!slug) return sendJson(res, 400, { error: 'Missing slug' });

  const { data: share, error: shareErr } = await supabase
    .from('bloom_shares')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();

  if (shareErr || !share) return sendJson(res, 404, { error: 'Bloom not found' });

  const { error: insertErr } = await supabase.from('bloom_reactions').insert({
    share_id: share.id,
    emoji,
    reply_note: replyNote,
  });
  if (insertErr) return sendJson(res, 500, { error: insertErr.message });
  return sendJson(res, 200, { ok: true });
}

async function handleStatus(req, res, supabase, urlObj) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const token = String(urlObj.searchParams.get('token') || '').trim();
  if (!token || token.length < 16) return sendJson(res, 400, { error: 'Invalid status token' });

  const { data: share, error: shareErr } = await supabase
    .from('bloom_shares')
    .select('id, slug, flower_type, recipient_name, opened_at, expires_at, burn_after_read, created_at')
    .eq('view_token', token)
    .maybeSingle();

  if (shareErr || !share) {
    return sendJson(res, 404, { error: 'Bloom not found or already burned' });
  }

  const { data: reactions } = await supabase
    .from('bloom_reactions')
    .select('id, emoji, reply_note, created_at')
    .eq('share_id', share.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return sendJson(res, 200, { share, reactions: reactions || [] });
}

async function handleCleanup(req, res, supabase) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && (req.headers.authorization || '') !== `Bearer ${cronSecret}`) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  const nowIso = new Date().toISOString();
  const { data: expiredRows, error: fetchError } = await supabase
    .from('bloom_shares')
    .select('id, slug')
    .lt('expires_at', nowIso)
    .limit(100);

  if (fetchError) return sendJson(res, 500, { error: fetchError.message });

  let deletedFiles = 0;
  let deletedRows = 0;
  if (expiredRows && expiredRows.length > 0) {
    for (const row of expiredRows) {
      const { data: files } = await supabase.storage.from('bloom-assets').list(row.slug, { limit: 50 });
      if (files && files.length > 0) {
        const paths = files.map((f) => `${row.slug}/${f.name}`);
        const { error: removeErr } = await supabase.storage.from('bloom-assets').remove(paths);
        if (!removeErr) deletedFiles += paths.length;
      }
    }
    const { error: deleteErr } = await supabase
      .from('bloom_shares')
      .delete()
      .in('id', expiredRows.map((r) => r.id));
    if (deleteErr) return sendJson(res, 500, { error: deleteErr.message });
    deletedRows = expiredRows.length;
  }

  const { data: deletedGardens } = await supabase
    .from('bloom_gardens')
    .delete()
    .lt('expires_at', nowIso)
    .select('id');

  return sendJson(res, 200, {
    deletedRows,
    deletedFiles,
    deletedGardens: deletedGardens ? deletedGardens.length : 0,
  });
}

module.exports = async (req, res) => {
  const supabase = getSupabase();
  if (!supabase) return sendJson(res, 500, { error: 'Missing Supabase server credentials' });

  const urlObj = new URL(req.url, 'https://theflowlabs.online');
  const action = urlObj.searchParams.get('action') || '';

  try {
    if (action === 'create') return await handleCreate(req, res, supabase);
    if (action === 'unlock') return await handleUnlock(req, res, supabase);
    if (action === 'burn') return await handleBurn(req, res, supabase);
    if (action === 'react') return await handleReact(req, res, supabase);
    if (action === 'status') return await handleStatus(req, res, supabase, urlObj);
    if (action === 'cleanup') return await handleCleanup(req, res, supabase);
    return sendJson(res, 404, { error: 'Unknown bloom action' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Server error' });
  }
};
