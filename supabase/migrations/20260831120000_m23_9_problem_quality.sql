-- M23.9 - Problem quality: practical, safe treatments (no invented dosages).
-- Idempotent: only improves existing shallow treatments; never re-inserts duplicates.
-- Scope: orchid_problems ONLY. No schema / care / taxonomy / retrieval changes.
-- Chemical products referenced only as "per its label" - no dosing invented.

-- ---------------------------------------------------------------------------
-- Cymbidium ensifolium
-- ---------------------------------------------------------------------------
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Cymbidium ensifolium';

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Anthracnose leaf spot') then
    update public.orchid_problems set treatment =
      'Remove and dispose of infected leaves away from the plant, improve air movement, avoid wetting foliage, and if the spots keep spreading apply a suitable registered fungicide strictly per its label.'
      where species_id = v_id and problem_name = 'Anthracnose leaf spot';
  end if;

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Insufficient flowering') then
    update public.orchid_problems set treatment =
      'Increase light gradually to avoid scorch, reduce nitrogen-heavy feeding, allow a drier, cooler rest before the flowering season, and let new growths harden before warm watering resumes.'
      where species_id = v_id and problem_name = 'Insufficient flowering';
  end if;

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Snails and slugs') then
    update public.orchid_problems set treatment =
      'Remove snails and slugs by hand in the evening, set traps or use a suitable bait strictly per its label, keep the area tidy and dry, and check under the pot and leaves regularly.'
      where species_id = v_id and problem_name = 'Snails and slugs';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Epidendrum radicans
-- ---------------------------------------------------------------------------
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Epidendrum radicans';

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Aphids on buds') then
    update public.orchid_problems set treatment =
      'Rinse aphids off with a gentle water stream, apply insecticidal soap per its label, control any ants that farm aphids, and isolate the plant if the infestation is heavy.'
      where species_id = v_id and problem_name = 'Aphids on buds';
  end if;

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Leaf yellowing overwater') then
    update public.orchid_problems set treatment =
      'Let the mix dry well between waterings, check the roots and repot in a fresh, free-draining medium if they are brown or mushy, and keep the new medium from staying soggy.'
      where species_id = v_id and problem_name = 'Leaf yellowing overwater';
  end if;

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Scale insects') then
    update public.orchid_problems set treatment =
      'Scrub off visible scales with a soft brush or fingertip, treat with horticultural oil per its label, quarantine new plants, and improve airflow and hygiene.'
      where species_id = v_id and problem_name = 'Scale insects';
  end if;
end $$;


-- ---------------------------------------------------------------------------
-- Miltonia spectabilis
-- ---------------------------------------------------------------------------
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Miltonia spectabilis';

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Leaf tip browning') then
    update public.orchid_problems set treatment =
      'Raise humidity around the plant, switch to soft or rain water, flush accumulated salts from the mix, and water before the medium dries out fully.'
      where species_id = v_id and problem_name = 'Leaf tip browning';
  end if;

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Pseudobulb rot') then
    update public.orchid_problems set treatment =
      'Cut away all rotted tissue with sterilized tools and dispose of it away from the plant, let the plant dry out, reduce watering, improve airflow, and keep water out of the leaf sheaths.'
      where species_id = v_id and problem_name = 'Pseudobulb rot';
  end if;

  if exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Red spider mites') then
    update public.orchid_problems set treatment =
      'Rinse the foliage with water, raise humidity and airflow, and if mites persist treat with insecticidal soap or a registered miticide strictly per its label.'
      where species_id = v_id and problem_name = 'Red spider mites';
  end if;
end $$;


-- ---------------------------------------------------------------------------
-- Transplant / repotting stress (repot-sensitive mix, added category).
-- Idempotent: inserts only if not already present (already live -> no-op).
-- ---------------------------------------------------------------------------
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Paphiopedilum insigne';

  if not exists (
    select 1 from public.orchid_problems
    where species_id = v_id and problem_name = 'Transplant / repotting stress'
  ) then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (
      v_id,
      'Transplant / repotting stress',
      'Wilting or limp leaves, yellowing of lower leaves, slowed or paused growth, and sometimes bud or sheath drop for a few weeks after repotting.',
      'Root disturbance during repotting, moving a plant into a much larger pot or different medium, or repotting while it was not actively growing.',
      'Keep the plant slightly more shaded and humid for 1-2 weeks after repotting, water less frequently than the pre-repot schedule until new root tips appear, avoid fertilizing until growth resumes, then resume the normal repotting interval from the care guide.',
      'low'
    );
  end if;
end $$;

