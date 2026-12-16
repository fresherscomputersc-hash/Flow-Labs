-- ============================================================
-- 0016_bloom_shares.sql
-- Interactive 3D Bloom Gift Shares + bloom-assets Storage Bucket
-- ============================================================

CREATE TABLE IF NOT EXISTS public.bloom_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  flower_type text NOT NULL CHECK (flower_type IN ('rose', 'sunflower', 'lotus', 'sakura')),
  message_type text NOT NULL CHECK (message_type IN ('love', 'sorry', 'miss_you', 'thank_you')),
  animation_style text NOT NULL CHECK (animation_style IN ('typographic', 'constellation')),
  recipient_name text,
  sender_name text,
  custom_note text,
  photo_url text,
  audio_url text,
  audio_preset text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bloom_shares_slug ON public.bloom_shares (slug);

ALTER TABLE public.bloom_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read by slug" ON public.bloom_shares;
CREATE POLICY "Allow public read by slug"
  ON public.bloom_shares FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public insert" ON public.bloom_shares;
CREATE POLICY "Allow public insert"
  ON public.bloom_shares FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

GRANT SELECT, INSERT ON public.bloom_shares TO anon, authenticated;

-- Storage bucket for uploaded photos & audio (10 MB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bloom-assets',
  'bloom-assets',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/wav', 'audio/mp4']
)
ON CONFLICT (id) DO UPDATE SET
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

DROP POLICY IF EXISTS "bloom-assets public read" ON storage.objects;
CREATE POLICY "bloom-assets public read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'bloom-assets');

DROP POLICY IF EXISTS "bloom-assets public upload" ON storage.objects;
CREATE POLICY "bloom-assets public upload"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'bloom-assets');
