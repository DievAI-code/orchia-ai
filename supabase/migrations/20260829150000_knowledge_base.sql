-- ============================================================================
-- Migration: knowledge_base_foundation
-- Purpose: Foundation tables for the ORCHIA AI knowledge base (orchids).
--          Data here is later consumed by AI Chat / Scanner context.
--
-- Security model (reuses existing ORCHIA AI roles — NO new role system):
--   * READ:  any authenticated user of ORCHIA AI (leaf-list policy by auth.uid()).
--   * WRITE: ONLY Founder/Admin, enforced server-side via the EXISTING
--            public.is_founder() function (security definer, from migration
--            20260829120000_founder_emails.sql). Founder identity is resolved
--            from auth.users, never trusted from the client.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) orchid_species — botanical registry of orchid species / hybrids.
-- ----------------------------------------------------------------------------
create table if not exists public.orchid_species (
  id               uuid primary key default gen_random_uuid(),
  scientific_name  text not null,
  genus            text,
  species_name     text,
  family           text default 'Orchidaceae',
  synonyms         text[],
  description      text,
  habitat          text,
  distribution     text,
  image_url        text,
  source           text,
  source_license   text,
  created_at       timestamptz not null default now()
);

-- Search indexes (scientific_name + genus) as required.
create index if not exists orchid_species_scientific_name_idx
  on public.orchid_species (scientific_name);
create index if not exists orchid_species_genus_idx
  on public.orchid_species (genus);

-- ----------------------------------------------------------------------------
-- 2) orchid_care — per-species care profile (light, watering, substrate, ...).
-- ----------------------------------------------------------------------------
create table if not exists public.orchid_care (
  id          uuid primary key default gen_random_uuid(),
  species_id  uuid references public.orchid_species(id) on delete cascade,
  light       text,
  watering    text,
  humidity    text,
  temperature text,
  substrate   text,
  fertilizer  text,
  repotting   text,
  flowering   text,
  created_at  timestamptz not null default now()
);

create index if not exists orchid_care_species_id_idx
  on public.orchid_care (species_id);

-- ----------------------------------------------------------------------------
-- 3) orchid_problems — common problems / symptoms / treatment per species.
-- ----------------------------------------------------------------------------
create table if not exists public.orchid_problems (
  id              uuid primary key default gen_random_uuid(),
  species_id      uuid references public.orchid_species(id) on delete cascade,
  problem_name    text,
  symptoms        text,
  possible_causes text,
  treatment       text,
  severity        text,
  created_at      timestamptz not null default now()
);

create index if not exists orchid_problems_species_id_idx
  on public.orchid_problems (species_id);

-- ----------------------------------------------------------------------------
-- 4) knowledge_sources — attribution / licensing for ingested knowledge.
-- ----------------------------------------------------------------------------
create table if not exists public.knowledge_sources (
  id           uuid primary key default gen_random_uuid(),
  source_name  text,
  source_url   text,
  license      text,
  attribution  text,
  created_at   timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- RLS — enable row level security (safe by default) and define policies.
-- Read: any authenticated ORCHIA AI user. Write: Founder/Admin only.
-- ----------------------------------------------------------------------------
alter table public.orchid_species   enable row level security;
alter table public.orchid_care      enable row level security;
alter table public.orchid_problems  enable row level security;
alter table public.knowledge_sources enable row level security;

-- ---- READ (authenticated) --------------------------------------------------
create policy "orchid_species_select_authenticated"
  on public.orchid_species for select
  to authenticated using (true);
create policy "orchid_care_select_authenticated"
  on public.orchid_care for select
  to authenticated using (true);
create policy "orchid_problems_select_authenticated"
  on public.orchid_problems for select
  to authenticated using (true);
create policy "knowledge_sources_select_authenticated"
  on public.knowledge_sources for select
  to authenticated using (true);

-- ---- WRITE (Founder/Admin only, via existing is_founder()) -----------------
create policy "orchid_species_insert_founder"
  on public.orchid_species for insert
  to authenticated with check (public.is_founder());
create policy "orchid_species_update_founder"
  on public.orchid_species for update
  to authenticated using (public.is_founder());
create policy "orchid_species_delete_founder"
  on public.orchid_species for delete
  to authenticated using (public.is_founder());

create policy "orchid_care_insert_founder"
  on public.orchid_care for insert
  to authenticated with check (public.is_founder());
create policy "orchid_care_update_founder"
  on public.orchid_care for update
  to authenticated using (public.is_founder());
create policy "orchid_care_delete_founder"
  on public.orchid_care for delete
  to authenticated using (public.is_founder());

create policy "orchid_problems_insert_founder"
  on public.orchid_problems for insert
  to authenticated with check (public.is_founder());
create policy "orchid_problems_update_founder"
  on public.orchid_problems for update
  to authenticated using (public.is_founder());
create policy "orchid_problems_delete_founder"
  on public.orchid_problems for delete
  to authenticated using (public.is_founder());

create policy "knowledge_sources_insert_founder"
  on public.knowledge_sources for insert
  to authenticated with check (public.is_founder());
create policy "knowledge_sources_update_founder"
  on public.knowledge_sources for update
  to authenticated using (public.is_founder());
create policy "knowledge_sources_delete_founder"
  on public.knowledge_sources for delete
  to authenticated using (public.is_founder());

-- Security definer functions used in policies must be callable by authenticated.
grant execute on function public.is_founder() to authenticated;

