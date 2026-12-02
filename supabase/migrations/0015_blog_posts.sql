-- ============================================================
-- 0015_blog_posts.sql
-- Enables Team Members & Admins to write, edit, and publish
-- engineering blog articles directly from Flow HQ.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.blog_posts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE,
  title           text NOT NULL,
  description     text NOT NULL DEFAULT '',
  category        text NOT NULL DEFAULT 'Systems & Architecture',
  read_time       text NOT NULL DEFAULT '5 min read',
  content         text[] NOT NULL DEFAULT '{}',
  author_id       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name     text NOT NULL DEFAULT 'Flow Labs Team',
  author_role     text NOT NULL DEFAULT 'Engineer',
  author_initials text NOT NULL DEFAULT 'FL',
  published       boolean NOT NULL DEFAULT false,
  published_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS blog_posts_published_idx
  ON public.blog_posts (published, created_at DESC);

ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

-- Public & authenticated users can read published posts
DROP POLICY IF EXISTS "Public read published blog posts" ON public.blog_posts;
CREATE POLICY "Public read published blog posts"
  ON public.blog_posts FOR SELECT
  TO anon, authenticated
  USING (published = true);

-- Internal team members (owner, admin, manager, member) can read all drafts
DROP POLICY IF EXISTS "Team read all blog posts" ON public.blog_posts;
CREATE POLICY "Team read all blog posts"
  ON public.blog_posts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin', 'manager', 'member')
        AND p.status = 'active'
    )
  );

-- Internal team members can create posts
DROP POLICY IF EXISTS "Team insert blog posts" ON public.blog_posts;
CREATE POLICY "Team insert blog posts"
  ON public.blog_posts FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin', 'manager', 'member')
        AND p.status = 'active'
    )
  );

-- Authors can update/delete their own posts; admins can update/delete any post
DROP POLICY IF EXISTS "Team update blog posts" ON public.blog_posts;
CREATE POLICY "Team update blog posts"
  ON public.blog_posts FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid() OR public.is_admin())
  WITH CHECK (author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Team delete blog posts" ON public.blog_posts;
CREATE POLICY "Team delete blog posts"
  ON public.blog_posts FOR DELETE
  TO authenticated
  USING (author_id = auth.uid() OR public.is_admin());

GRANT SELECT ON public.blog_posts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blog_posts TO authenticated;
