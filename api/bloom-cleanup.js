const { createClient } = require('@supabase/supabase-js');

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, POST');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.authorization || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'Missing Supabase server credentials' }));
    return;
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  try {
    const nowIso = new Date().toISOString();
    const { data: expiredRows, error: fetchError } = await supabase
      .from('bloom_shares')
      .select('id, slug')
      .lt('expires_at', nowIso)
      .limit(100);

    if (fetchError) {
      throw new Error(fetchError.message);
    }

    if (!expiredRows || expiredRows.length === 0) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ deletedRows: 0, deletedFiles: 0 }));
      return;
    }

    let deletedFiles = 0;

    for (const row of expiredRows) {
      const { data: files } = await supabase.storage
        .from('bloom-assets')
        .list(row.slug, { limit: 50 });

      if (files && files.length > 0) {
        const paths = files.map((f) => `${row.slug}/${f.name}`);
        const { error: removeErr } = await supabase.storage
          .from('bloom-assets')
          .remove(paths);
        if (!removeErr) {
          deletedFiles += paths.length;
        }
      }
    }

    const ids = expiredRows.map((r) => r.id);
    const { error: deleteErr } = await supabase
      .from('bloom_shares')
      .delete()
      .in('id', ids);

    if (deleteErr) {
      throw new Error(deleteErr.message);
    }

    // Also clear expired group bouquet gardens
    const { data: deletedGardens } = await supabase
      .from('bloom_gardens')
      .delete()
      .lt('expires_at', nowIso)
      .select('id');

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        deletedRows: expiredRows.length,
        deletedFiles,
        deletedGardens: deletedGardens ? deletedGardens.length : 0,
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err.message || 'Cleanup failed' }));
  }
};
