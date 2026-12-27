-- Phase 1 upgrade: 3D Single/Bouquet arrangement + crisp pixel/ASCII/eye photo reveal options.
-- Forward-only, additive, and backward compatible with all existing gifts.

alter table public.bloom_shares
  add column if not exists arrangement text not null default 'single',
  add column if not exists photo_subject text not null default 'portrait',
  add column if not exists pixel_style text not null default 'halftone';

alter table public.bloom_shares
  drop constraint if exists bloom_shares_arrangement_check,
  drop constraint if exists bloom_shares_photo_subject_check,
  drop constraint if exists bloom_shares_pixel_style_check,
  add constraint bloom_shares_arrangement_check check (arrangement in ('single', 'bouquet')) not valid,
  add constraint bloom_shares_photo_subject_check check (photo_subject in ('portrait', 'eye')) not valid,
  add constraint bloom_shares_pixel_style_check check (pixel_style in ('halftone', 'braille', 'mosaic', 'ascii')) not valid;

create or replace function public.bloom_create_share(p_payload jsonb, p_upload text, p_garden text, p_invite text)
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
    arrangement, photo_subject, pixel_style,
    recipient_name, sender_name, custom_note, message_phrase, message_language, audio_preset, reveal_at, expires_at,
    burn_after_read, pin_hash, pin_hint, view_token, garden_id, media_assets, sender_id)
  values (v_share.slug, v_share.flower_type, v_share.message_type, v_share.animation_style, v_share.theme,
    coalesce(v_share.arrangement, 'single'),
    coalesce(v_share.photo_subject, 'portrait'),
    coalesce(v_share.pixel_style, 'halftone'),
    v_share.recipient_name, v_share.sender_name, v_share.custom_note, v_share.message_phrase, v_share.message_language,
    case when v_upload.assets ? 'audio' then null else v_share.audio_preset end,
    v_share.reveal_at, v_share.expires_at, v_share.burn_after_read, v_share.pin_hash, v_share.pin_hint,
    v_share.view_token, v_share.garden_id, coalesce(v_upload.assets, '{}'::jsonb), v_share.sender_id);
  return jsonb_build_object('slug', v_share.slug, 'reveal_at', v_share.reveal_at, 'expires_at', v_share.expires_at);
exception when unique_violation then
  return jsonb_build_object('code','slug_unavailable');
end $$;

revoke all on function public.bloom_create_share(jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.bloom_create_share(jsonb, text, text, text) to service_role;
