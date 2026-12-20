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

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const supabase = getSupabase();
  if (!supabase) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'Missing Supabase server credentials' }));
    return;
  }

  const body = parseBody(req);
  const slug = String(body.slug || '').trim().slice(0, 32);
  const pin = String(body.pin || '').trim().slice(0, 12);

  if (!slug || !pin) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Slug and PIN are required' }));
    return;
  }

  const { data, error } = await supabase
    .from('bloom_shares')
    .select(
      'id, slug, flower_type, message_type, animation_style, theme, recipient_name, sender_name, custom_note, photo_url, photo_url_2, audio_url, audio_preset, voice_note_url, reveal_at, burn_after_read, pin_hash, pin_hint, expires_at, created_at'
    )
    .eq('slug', slug)
    .maybeSingle();

  if (error || !data) {
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Bloom not found' }));
    return;
  }

  if (data.pin_hash) {
    const attempt = crypto.createHash('sha256').update(`${slug}:${pin}`).digest('hex');
    const a = Buffer.from(attempt, 'hex');
    const b = Buffer.from(data.pin_hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.statusCode = 403;
      res.end(JSON.stringify({ error: 'Incorrect PIN or date' }));
      return;
    }
  }

  const { pin_hash: _omit, ...safeRecord } = data;
  res.statusCode = 200;
  res.end(JSON.stringify({ record: safeRecord }));
};
