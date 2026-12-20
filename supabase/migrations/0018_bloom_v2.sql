-- Bloom V2 schema: themes, dual photos, voice notes, time capsules, PIN locks, burn-after-read, reactions, and group gardens

create table if not exists public.bloom_gardens (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text,
  recipient_name text,
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

create index if not exists idx_bloom_gardens_slug on public.bloom_gardens (slug);

alter table public.bloom_gardens enable row level security;

drop policy if exists "Allow public read gardens" on public.bloom_gardens;
create policy "Allow public read gardens"
  on public.bloom_gardens for select
  using (true);

drop policy if exists "Allow public insert gardens" on public.bloom_gardens;
create policy "Allow public insert gardens"
  on public.bloom_gardens for insert
  with check (true);

alter table public.bloom_shares
  add column if not exists theme text not null default 'default',
  add column if not exists photo_url_2 text,
  add column if not exists voice_note_url text,
  add column if not exists reveal_at timestamptz,
  add column if not exists burn_after_read boolean not null default false,
  add column if not exists burned_at timestamptz,
  add column if not exists pin_hash text,
  add column if not exists pin_hint text,
  add column if not exists view_token text unique,
  add column if not exists opened_at timestamptz,
  add column if not exists garden_id uuid references public.bloom_gardens(id) on delete set null;

create index if not exists idx_bloom_shares_garden_id on public.bloom_shares (garden_id);
create index if not exists idx_bloom_shares_view_token on public.bloom_shares (view_token);

create table if not exists public.bloom_reactions (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.bloom_shares(id) on delete cascade,
  emoji text not null,
  reply_note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_bloom_reactions_share_id on public.bloom_reactions (share_id);

alter table public.bloom_reactions enable row level security;

drop policy if exists "Allow public insert reactions" on public.bloom_reactions;
create policy "Allow public insert reactions"
  on public.bloom_reactions for insert
  with check (true);
