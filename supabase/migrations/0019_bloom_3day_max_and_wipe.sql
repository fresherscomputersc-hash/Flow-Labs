-- Wipe all existing Bloom user creations and enforce a 3-day maximum lifetime
delete from public.bloom_reactions;
delete from public.bloom_shares;
delete from public.bloom_gardens;

alter table public.bloom_shares
  alter column expires_at set default (now() + interval '3 days');

alter table public.bloom_gardens
  alter column expires_at set default (now() + interval '3 days');
