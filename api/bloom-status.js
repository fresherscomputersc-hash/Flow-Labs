const { createClient } = require('@supabase/supabase-js');

function getSupabase() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const supabase = getSupabase();
  if (!supabase) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'Missing Supabase server credentials' }));
    return;
  }

  const url = new URL(req.url, 'https://theflowlabs.online');
  const token = String(url.searchParams.get('token') || '').trim();
  if (!token || token.length < 16) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid status token' }));
    return;
  }

  const { data: share, error: shareErr } = await supabase
    .from('bloom_shares')
    .select('id, slug, flower_type, recipient_name, opened_at, expires_at, burn_after_read, created_at')
    .eq('view_token', token)
    .maybeSingle();

  if (shareErr || !share) {
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Bloom not found or already burned' }));
    return;
  }

  const { data: reactions } = await supabase
    .from('bloom_reactions')
    .select('id, emoji, reply_note, created_at')
    .eq('share_id', share.id)
    .order('created_at', { ascending: false })
    .limit(20);

  res.statusCode = 200;
  res.end(
    JSON.stringify({
      share,
      reactions: reactions || [],
    })
  );
};
