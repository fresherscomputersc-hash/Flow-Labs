-- Allow 'classic_rose' smooth botanical mode inside public.bloom_shares.animation_style
do $$
declare
  c_name text;
begin
  select con.conname
    into c_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'bloom_shares'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%animation_style%';

  if c_name is not null then
    execute format('alter table public.bloom_shares drop constraint %I', c_name);
  end if;
end $$;

alter table public.bloom_shares
  add constraint bloom_shares_animation_style_check
  check (
    animation_style in (
      'typographic',
      'constellation',
      'ascii_heart',
      'ascii_letter',
      'ascii_portrait',
      'classic_rose'
    )
  );
