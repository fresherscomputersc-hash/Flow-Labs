-- Apply together with the API-only Bloom clients. Roll forward for fixes: restoring
-- old anonymous policies would expose gift content and credentials.
revoke all on public.bloom_shares, public.bloom_gardens, public.bloom_reactions from public, anon, authenticated;
revoke all on public.bloom_shares, public.bloom_gardens, public.bloom_reactions from service_role;
grant select, insert, update, delete on public.bloom_shares, public.bloom_gardens, public.bloom_reactions to service_role;
drop policy if exists "Allow public read by slug" on public.bloom_shares;
drop policy if exists "Allow public insert" on public.bloom_shares;
drop policy if exists "Allow public read gardens" on public.bloom_gardens;
drop policy if exists "Allow public insert gardens" on public.bloom_gardens;
drop policy if exists "Allow public insert reactions" on public.bloom_reactions;

drop policy if exists "bloom-assets public read" on storage.objects;
drop policy if exists "bloom-assets public upload" on storage.objects;
update storage.buckets set public = false where id = 'bloom-assets';
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bloom-private-assets', 'bloom-private-assets', false, 10485760,
  array['image/jpeg','image/png','image/webp','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/x-m4a','audio/webm','audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Restrictive policies also cover unrelated permissive policies that might exist in Storage.
create policy bloom_media_not_directly_accessible on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id not in ('bloom-assets', 'bloom-private-assets'))
  with check (bucket_id not in ('bloom-assets', 'bloom-private-assets'));

alter table public.bloom_shares
  drop constraint if exists bloom_shares_message_type_check,
  drop constraint if exists bloom_shares_animation_style_check,
  add constraint bloom_shares_animation_style_check check (animation_style in
    ('botanical','typographic','constellation','ascii_heart','ascii_letter','ascii_portrait','classic_rose')) not valid,
  add constraint bloom_shares_message_type_check check (message_type in
    ('love','sorry','miss_you','thank_you','birthday','congrats','anniversary','get_well','custom')) not valid,
  alter column expires_at set default (now() + interval '720 hours'),
  add column message_phrase text,
  add column message_language text,
  add column media_assets jsonb,
  add column sender_id uuid,
  add column finished_at timestamptz,
  add column revoked_at timestamptz,
  add column burn_access_hash text,
  add column burn_claimed_at timestamptz,
  add column media_cleaned_at timestamptz,
  add constraint bloom_shares_phrase_check check (
    (message_phrase is null or char_length(message_phrase) between 1 and 160)
    and (message_language is null or char_length(message_language) between 1 and 35)
    and (message_type <> 'custom' or media_cleaned_at is not null or (message_phrase is not null and message_language is not null))
  ) not valid,
  add constraint bloom_shares_private_media_check check (media_assets is null or (
    jsonb_typeof(media_assets) = 'object' and photo_url is null and photo_url_2 is null and audio_url is null and voice_note_url is null
  )) not valid;

alter table public.bloom_gardens
  alter column expires_at set default (now() + interval '720 hours'),
  add column reveal_at timestamptz,
  add column sender_id uuid,
  add column invite_hash text,
  add column host_hash text,
  add column closed_at timestamptz,
  add column revoked_at timestamptz,
  add constraint bloom_gardens_window_check check (reveal_at is null or (
    expires_at > reveal_at and expires_at <= reveal_at + interval '720 hours'
  )) not valid;

create index bloom_shares_sender_inbox_idx on public.bloom_shares (sender_id, created_at desc, id desc) where sender_id is not null;
create index bloom_gardens_sender_inbox_idx on public.bloom_gardens (sender_id, created_at desc) where sender_id is not null;

create table public.bloom_upload_batches (
  token_hash text primary key,
  slug text not null,
  assets jsonb not null,
  expires_at timestamptz not null default (now() + interval '2 hours'),
  used_at timestamptz
);
create table public.bloom_recipient_access (
  token_hash text primary key,
  share_id uuid not null references public.bloom_shares(id) on delete cascade,
  expires_at timestamptz not null
);
create table public.bloom_rate_windows (
  rate_key text not null,
  window_start timestamptz not null,
  expires_at timestamptz not null,
  hits integer not null,
  primary key (rate_key, window_start)
);
create index bloom_upload_batches_expiry_idx on public.bloom_upload_batches (expires_at);
create index bloom_recipient_access_expiry_idx on public.bloom_recipient_access (expires_at);
create index bloom_recipient_access_share_idx on public.bloom_recipient_access (share_id);
create index bloom_rate_windows_expiry_idx on public.bloom_rate_windows (expires_at);

alter table public.bloom_upload_batches enable row level security;
alter table public.bloom_recipient_access enable row level security;
alter table public.bloom_rate_windows enable row level security;
revoke all on public.bloom_upload_batches, public.bloom_recipient_access, public.bloom_rate_windows from public, anon, authenticated;
grant select, insert, update, delete on public.bloom_upload_batches, public.bloom_recipient_access, public.bloom_rate_windows to service_role;

create function public.bloom_rate(p_key text, p_limit integer, p_seconds integer)
returns boolean language plpgsql set search_path = '' as $$
declare
  v_start timestamptz;
  v_hits integer;
begin
  if p_seconds not between 10 and 86400 or p_limit not between 1 and 10000 or length(p_key) > 120 then return false; end if;
  v_start := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_seconds) * p_seconds);
  insert into public.bloom_rate_windows (rate_key, window_start, expires_at, hits)
    values (p_key, v_start, v_start + make_interval(secs => p_seconds), 1)
    on conflict (rate_key, window_start) do update set hits = bloom_rate_windows.hits + 1
      where bloom_rate_windows.hits < p_limit
    returning hits into v_hits;
  return v_hits is not null;
end $$;

create function public.bloom_create_share(p_payload jsonb, p_upload text, p_garden text, p_invite text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_share public.bloom_shares := jsonb_populate_record(null::public.bloom_shares, p_payload);
  v_upload public.bloom_upload_batches%rowtype;
  v_garden public.bloom_gardens%rowtype;
  v_days integer := (p_payload->>'expiry_days')::integer;
  v_check timestamptz := clock_timestamp();
begin
  if p_garden is not null then
    -- Serialize contribution admission, host close/revoke/rotation, and the cap.
    select * into v_garden from public.bloom_gardens where slug = p_garden for update;
    v_check := clock_timestamp();
    if not found or p_invite is null or v_garden.invite_hash is distinct from p_invite
      or v_garden.reveal_at is null or v_garden.reveal_at <= v_check or v_garden.expires_at <= v_check
      or v_garden.closed_at is not null or v_garden.revoked_at is not null then
      return jsonb_build_object('code','invite_unavailable');
    end if;
    if (select count(*) from public.bloom_shares where garden_id = v_garden.id) >= 30 then
      return jsonb_build_object('code','garden_full');
    end if;
    if v_share.burn_after_read or v_share.pin_hash is not null then return jsonb_build_object('code','invalid_request'); end if;
    v_share.garden_id := v_garden.id;
    v_share.reveal_at := v_garden.reveal_at;
    v_share.expires_at := v_garden.expires_at;
    v_share.recipient_name := v_garden.recipient_name;
  else
    if v_days is null or v_days not in (1, 2, 7, 30) or (v_share.reveal_at is not null
      and (v_share.reveal_at <= v_check or v_share.reveal_at > v_check + interval '8760 hours')) then
      return jsonb_build_object('code','invalid_request');
    end if;
    v_share.expires_at := coalesce(v_share.reveal_at, v_check) + make_interval(hours => 24 * v_days);
  end if;

  if p_upload is not null then
    select * into v_upload from public.bloom_upload_batches where token_hash = p_upload for update;
    if not found or v_upload.slug <> v_share.slug or v_upload.used_at is not null or v_upload.expires_at <= clock_timestamp() then
      return jsonb_build_object('code','upload_unavailable');
    end if;
    if p_payload ? 'requested_paths' and p_payload->'requested_paths' is distinct from (
      select jsonb_object_agg(asset.slot, asset.file->>'path') from jsonb_each(v_upload.assets) as asset(slot, file)
    ) then return jsonb_build_object('code','upload_unavailable'); end if;
    if exists (
      select 1 from jsonb_each(v_upload.assets) as asset(slot, file)
      where not exists (
        select 1 from storage.objects o where o.bucket_id = 'bloom-private-assets' and o.name = asset.file->>'path'
          and o.metadata->>'mimetype' = asset.file->>'content_type' and o.metadata->>'size' = asset.file->>'size'
          and o.metadata->>'cacheControl' in ('max-age=0', 'no-store')
      )
    ) then return jsonb_build_object('code','upload_incomplete'); end if;
  end if;
  if (v_share.animation_style = 'ascii_portrait' or coalesce(v_upload.assets ? 'photo_2', false))
    and not coalesce(v_upload.assets ? 'photo', false) then return jsonb_build_object('code','invalid_request'); end if;
  if p_upload is not null then
    update public.bloom_upload_batches set used_at = clock_timestamp() where token_hash = p_upload;
  end if;

  insert into public.bloom_shares (slug, flower_type, message_type, animation_style, theme,
    recipient_name, sender_name, custom_note, message_phrase, message_language, audio_preset, reveal_at, expires_at,
    burn_after_read, pin_hash, pin_hint, view_token, garden_id, media_assets, sender_id)
  values (v_share.slug, v_share.flower_type, v_share.message_type, v_share.animation_style, v_share.theme,
    v_share.recipient_name, v_share.sender_name, v_share.custom_note, v_share.message_phrase, v_share.message_language,
    case when v_upload.assets ? 'audio' then null else v_share.audio_preset end,
    v_share.reveal_at, v_share.expires_at, v_share.burn_after_read, v_share.pin_hash, v_share.pin_hint,
    v_share.view_token, v_share.garden_id, coalesce(v_upload.assets, '{}'::jsonb), v_share.sender_id);
  return jsonb_build_object('slug', v_share.slug, 'reveal_at', v_share.reveal_at, 'expires_at', v_share.expires_at);
exception when unique_violation then
  return jsonb_build_object('code','slug_unavailable');
end $$;

create function public.bloom_gate(p_share public.bloom_shares, p_now timestamptz)
returns text language plpgsql set search_path = '' as $$
declare
  v_garden public.bloom_gardens%rowtype;
begin
  if p_share.revoked_at is not null then return 'unavailable'; end if;
  if p_share.garden_id is not null then
    select * into v_garden from public.bloom_gardens where id = p_share.garden_id for share;
    if not found or v_garden.revoked_at is not null then return 'unavailable'; end if;
    if v_garden.expires_at <= p_now then return 'expired'; end if;
    if v_garden.reveal_at > p_now then return 'scheduled'; end if;
  end if;
  if p_share.expires_at <= p_now then return 'expired'; end if;
  if p_share.reveal_at > p_now then return 'scheduled'; end if;
  return null;
end $$;

create function public.bloom_open(p_slug text, p_token text, p_resume boolean, p_checked_pin text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_share public.bloom_shares%rowtype;
  v_now timestamptz;
  v_gate text;
begin
  select * into v_share from public.bloom_shares where slug = p_slug for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  v_now := clock_timestamp();
  v_gate := public.bloom_gate(v_share, v_now);
  if v_gate is not null then return jsonb_build_object('code', v_gate); end if;
  if v_share.burned_at is not null then return jsonb_build_object('code','unavailable'); end if;
  if v_share.garden_id is not null then
    v_share.expires_at := least(v_share.expires_at, (select expires_at from public.bloom_gardens where id = v_share.garden_id));
  end if;

  if p_resume then
    if not exists (select 1 from public.bloom_recipient_access where token_hash = p_token and share_id = v_share.id and expires_at > v_now) then
      return jsonb_build_object('code','access_expired');
    end if;
  else
    if v_share.burn_access_hash is not null then return jsonb_build_object('code','unavailable'); end if;
    if v_share.pin_hash is distinct from p_checked_pin then return jsonb_build_object('code','incorrect_pin'); end if;
    insert into public.bloom_recipient_access (token_hash, share_id, expires_at)
      values (p_token, v_share.id, least(v_share.expires_at, v_now + interval '2 hours'));
    update public.bloom_shares set opened_at = coalesce(opened_at, v_now),
      burn_access_hash = case when burn_after_read then p_token else null end,
      burn_claimed_at = case when burn_after_read then v_now else null end
      where id = v_share.id;
  end if;
  return jsonb_build_object('record', to_jsonb(v_share));
end $$;

create function public.bloom_complete(p_slug text, p_token text, p_operation text, p_emoji text, p_note text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_share public.bloom_shares%rowtype;
  v_gate text;
  v_now timestamptz;
begin
  select * into v_share from public.bloom_shares where slug = p_slug for update;
  if not found then return jsonb_build_object('code','not_found'); end if;
  v_now := clock_timestamp();
  v_gate := public.bloom_gate(v_share, v_now);
  if v_gate is not null then return jsonb_build_object('code', v_gate); end if;
  if not exists (select 1 from public.bloom_recipient_access where token_hash = p_token and share_id = v_share.id and expires_at > v_now)
    or (v_share.burn_after_read and v_share.burn_access_hash is distinct from p_token) then
    return jsonb_build_object('code','access_expired');
  end if;
  if p_operation = 'finish' then
    update public.bloom_shares set finished_at = coalesce(finished_at, v_now),
      burned_at = case when burn_after_read then coalesce(burned_at, v_now) else null end where id = v_share.id;
    return jsonb_build_object('ok', true, 'burned', v_share.burn_after_read);
  elsif p_operation = 'react' and p_emoji in ('❤️','✨','🥹','🌸') and (p_note is null or char_length(p_note) <= 160) then
    if not exists (select 1 from public.bloom_reactions where share_id = v_share.id) then
      insert into public.bloom_reactions (share_id, emoji, reply_note) values (v_share.id, p_emoji, p_note);
    end if;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('code','invalid_request');
end $$;

create function public.bloom_sender_manage(p_slug text, p_sender uuid, p_operation text, p_days integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_share public.bloom_shares%rowtype;
  v_expiry timestamptz;
  v_now timestamptz;
begin
  select * into v_share from public.bloom_shares where slug = p_slug and sender_id = p_sender for update;
  if not found or p_sender is null then return jsonb_build_object('code','not_found'); end if;
  v_now := clock_timestamp();
  if p_operation = 'revoke' then
    update public.bloom_shares set revoked_at = coalesce(revoked_at, v_now) where id = v_share.id returning * into v_share;
  elsif p_operation = 'extend' and p_days in (1, 2, 7, 30) then
    v_expiry := greatest(v_now, v_share.reveal_at) + make_interval(hours => 24 * p_days);
    if v_share.revoked_at is not null or v_share.burned_at is not null or v_share.burn_access_hash is not null
      or v_share.expires_at <= v_now or v_share.garden_id is not null or v_expiry <= v_share.expires_at then
      return jsonb_build_object('code','extend_unavailable');
    end if;
    update public.bloom_shares set expires_at = v_expiry where id = v_share.id returning * into v_share;
  else return jsonb_build_object('code','invalid_request');
  end if;
  return jsonb_build_object('share', to_jsonb(v_share));
end $$;

create function public.bloom_cleanup_candidates()
returns setof public.bloom_shares language sql set search_path = '' as $$
  select s.* from public.bloom_shares s left join public.bloom_gardens g on g.id = s.garden_id
  where s.media_cleaned_at is null
    -- Wait out any still-valid create-only Storage grants before deleting their paths.
    and (s.media_assets is null or s.media_assets = '{}'::jsonb or s.created_at <= now() - interval '2 hours 30 minutes')
    and (s.expires_at <= now() or s.revoked_at is not null or s.burned_at is not null
    or s.burn_claimed_at <= now() - interval '2 hours' or g.revoked_at is not null or g.expires_at <= now())
  order by s.created_at, s.id limit 100;
$$;

create function public.bloom_cleanup_records()
returns void language plpgsql set search_path = '' as $$
begin
  delete from public.bloom_rate_windows where expires_at <= now();
  delete from public.bloom_recipient_access where expires_at <= now();
  delete from public.bloom_upload_batches where used_at is not null and expires_at <= now() - interval '30 minutes';
  delete from public.bloom_shares where media_cleaned_at is not null
    and least(expires_at, revoked_at, burned_at, media_cleaned_at) <= now() - interval '30 days';
  delete from public.bloom_gardens g where least(g.expires_at, g.revoked_at) <= now() - interval '30 days'
    and not exists (select 1 from public.bloom_shares s where s.garden_id = g.id);
end $$;

revoke all on function public.bloom_rate(text, integer, integer),
  public.bloom_create_share(jsonb, text, text, text), public.bloom_gate(public.bloom_shares, timestamptz),
  public.bloom_open(text, text, boolean, text), public.bloom_complete(text, text, text, text, text),
  public.bloom_sender_manage(text, uuid, text, integer), public.bloom_cleanup_candidates(), public.bloom_cleanup_records()
  from public, anon, authenticated;
grant execute on function public.bloom_rate(text, integer, integer),
  public.bloom_create_share(jsonb, text, text, text), public.bloom_gate(public.bloom_shares, timestamptz),
  public.bloom_open(text, text, boolean, text), public.bloom_complete(text, text, text, text, text),
  public.bloom_sender_manage(text, uuid, text, integer), public.bloom_cleanup_candidates(), public.bloom_cleanup_records()
  to service_role;
