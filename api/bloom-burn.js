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
  if (!slug) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Missing slug' }));
    return;
  }

  const { data: row, error: fetchErr } = await supabase
    .from('bloom_shares')
    .select('id, slug, burn_after_read')
    .eq('slug', slug)
    .maybeSingle();

  if (fetchErr || !row) {
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  if (!row.burn_after_read) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'Bloom is not marked burn-after-read' }));
    return;
  }

  const { data: files } = await supabase.storage
    .from('bloom-assets')
    .list(row.slug, { limit: 50 });

  if (files && files.length > 0) {
    const paths = files.map((f) => `${row.slug}/${f.name}`);
    await supabase.storage.from('bloom-assets').remove(paths);
  }

  await supabase.from('bloom_shares').delete().eq('id', row.id);

  res.statusCode = 200;
  res.end(JSON.stringify({ burned: true }));
};
