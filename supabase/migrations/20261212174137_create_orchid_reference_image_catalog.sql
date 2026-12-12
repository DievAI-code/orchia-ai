-- Licensed visual reference image catalog for the OrchiLife orchid knowledge base.
-- Images remain hosted by their publishers; we store source metadata and attribution.
create table if not exists public.orchid_reference_images (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_record_id text,
  source_page_url text not null,
  image_url text not null,
  thumbnail_url text,
  scientific_name text,
  genus text,
  family text not null default 'Orchidaceae',
  common_names text[] not null default '{}',
  plant_organ text,
  description text,
  observed_country text,
  observed_at date,
  creator_name text,
  license_code text not null,
  license_url text,
  attribution_text text not null,
  language_code text,
  metadata jsonb not null default '{}'::jsonb,
  review_status text not null default 'pending'
    check (review_status in ('pending','approved','rejected')),
  commercial_use_allowed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orchid_reference_images_source_record_unique unique (source_name, source_record_id),
  constraint orchid_reference_images_license_check
    check (license_code in ('CC0','CC-BY','CC-BY-4.0','CC-BY-SA','CC-BY-SA-4.0','PUBLIC-DOMAIN','OTHER'))
);

create index if not exists orchid_reference_images_taxon_idx
  on public.orchid_reference_images (lower(scientific_name), lower(genus))
  where review_status = 'approved';
create index if not exists orchid_reference_images_genus_idx
  on public.orchid_reference_images (lower(genus), plant_organ)
  where review_status = 'approved';
create index if not exists orchid_reference_images_source_idx
  on public.orchid_reference_images (source_name, review_status);
create index if not exists orchid_reference_images_metadata_gin
  on public.orchid_reference_images using gin (metadata);

alter table public.orchid_reference_images enable row level security;

drop policy if exists orchid_reference_images_select_approved on public.orchid_reference_images;
create policy orchid_reference_images_select_approved
  on public.orchid_reference_images for select to authenticated
  using (review_status = 'approved');

drop policy if exists orchid_reference_images_founder_insert on public.orchid_reference_images;
create policy orchid_reference_images_founder_insert
  on public.orchid_reference_images for insert to authenticated
  with check (is_founder());

drop policy if exists orchid_reference_images_founder_update on public.orchid_reference_images;
create policy orchid_reference_images_founder_update
  on public.orchid_reference_images for update to authenticated
  using (is_founder()) with check (is_founder());

drop policy if exists orchid_reference_images_founder_delete on public.orchid_reference_images;
create policy orchid_reference_images_founder_delete
  on public.orchid_reference_images for delete to authenticated
  using (is_founder());

grant select, insert, update, delete on public.orchid_reference_images to authenticated;
