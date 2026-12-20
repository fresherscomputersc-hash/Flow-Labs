-- Add automatic expiration support to bloom_shares
alter table public.bloom_shares
  add column if not exists expires_at timestamptz not null default (now() + interval '30 days');

create index if not exists idx_bloom_shares_expires_at
  on public.bloom_shares (expires_at);
