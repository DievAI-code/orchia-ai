-- Explicit per-record consent for transferring media and AI history with a plant passport.
alter table public.plant_photos
  add column if not exists share_with_next_owner boolean not null default false;

alter table public.plant_scans
  add column if not exists share_with_next_owner boolean not null default false;

create index if not exists plant_photos_transfer_opt_in_idx
  on public.plant_photos (plant_id, user_id)
  where share_with_next_owner = true;

create index if not exists plant_scans_transfer_opt_in_idx
  on public.plant_scans (plant_id, user_id)
  where share_with_next_owner = true;

create or replace function private.transfer_orchid_plant(
  p_plant_id uuid,
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_transfer_type text,
  p_marketplace_order_id uuid default null,
  p_exchange_deal_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare
  v_plant public.plants%rowtype;
  v_passport public.plant_events%rowtype;
  v_has_passport boolean := false;
begin
  if p_plant_id is null then return; end if;
  if p_from_user_id is null or p_to_user_id is null or p_from_user_id = p_to_user_id then
    raise exception 'INVALID_PLANT_TRANSFER_PARTIES';
  end if;
  if p_transfer_type not in ('sale', 'exchange') then
    raise exception 'INVALID_PLANT_TRANSFER_TYPE';
  end if;

  select * into v_plant
  from public.plants
  where id = p_plant_id
  for update;

  if not found or v_plant.user_id <> p_from_user_id then
    raise exception 'PLANT_OWNERSHIP_CHANGED';
  end if;

  select * into v_passport
  from public.plant_events
  where plant_id = p_plant_id
    and user_id = p_from_user_id
    and event_type = 'passport_details'
  order by event_date desc, created_at desc
  limit 1;
  v_has_passport := found;

  update public.plants
  set user_id = p_to_user_id, updated_at = now()
  where id = p_plant_id and user_id = p_from_user_id;

  if not found then
    raise exception 'PLANT_OWNERSHIP_CHANGED';
  end if;

  if v_has_passport then
    insert into public.plant_events
      (plant_id, user_id, event_type, title, description, event_date, metadata, share_with_next_owner)
    values
      (p_plant_id, p_to_user_id, 'passport_details', v_passport.title,
       v_passport.description, v_passport.event_date,
       coalesce(v_passport.metadata, '{}'::jsonb),
       false);
  end if;

  insert into public.plant_events
    (plant_id, user_id, event_type, title, description, event_date, metadata, share_with_next_owner)
  select
    e.plant_id, p_to_user_id, e.event_type, e.title, e.description, e.event_date,
    coalesce(e.metadata, '{}'::jsonb),
    false
  from public.plant_events e
  where e.plant_id = p_plant_id
    and e.user_id = p_from_user_id
    and e.share_with_next_owner = true
    and e.event_type not in ('passport_details', 'ownership_transfer');

  insert into public.plant_photos
    (plant_id, user_id, image_url, caption, taken_at, created_at, share_with_next_owner)
  select
    p.plant_id, p_to_user_id, p.image_url, p.caption, p.taken_at, p.created_at, false
  from public.plant_photos p
  where p.plant_id = p_plant_id
    and p.user_id = p_from_user_id
    and p.share_with_next_owner = true;

  insert into public.plant_scans
    (plant_id, user_id, image_url, scan_type, health_score, status, analysis, recommendations, risk_level, created_at, share_with_next_owner)
  select
    s.plant_id, p_to_user_id, s.image_url, s.scan_type, s.health_score, s.status,
    s.analysis, s.recommendations, s.risk_level, s.created_at, false
  from public.plant_scans s
  where s.plant_id = p_plant_id
    and s.user_id = p_from_user_id
    and s.share_with_next_owner = true;

  insert into public.plant_ownership_transfers
    (plant_id, from_user_id, to_user_id, transfer_type, marketplace_order_id, exchange_deal_id)
  values
    (p_plant_id, p_from_user_id, p_to_user_id, p_transfer_type, p_marketplace_order_id, p_exchange_deal_id);

  insert into public.plant_events
    (plant_id, user_id, event_type, title, description, event_date, metadata, share_with_next_owner)
  select
    t.plant_id, p_to_user_id, 'ownership_transfer', null, null, t.transferred_at,
    jsonb_build_object('transfer_type', t.transfer_type),
    false
  from public.plant_ownership_transfers t
  where t.plant_id = p_plant_id
  order by t.transferred_at asc;
end;
$$;

revoke all on function private.transfer_orchid_plant(uuid, uuid, uuid, text, uuid, uuid) from public, anon, authenticated;
