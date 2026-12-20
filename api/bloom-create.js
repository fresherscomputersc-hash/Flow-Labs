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
  if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid slug' }));
    return;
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
    expires_at: body.expires_at,
  };

  const { error } = await supabase.from('bloom_shares').insert(payload);
  if (error) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: error.message }));
    return;
  }

  res.statusCode = 200;
  res.end(
    JSON.stringify({
      slug,
      view_token: viewToken,
      expires_at: payload.expires_at,
    })
  );
};
