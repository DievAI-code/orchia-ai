-- M23.9 - Problem quality: practical, safe treatment guidance.
-- Applies the 9 remaining shallow treatments that were NOT applied by the
-- earlier (already-recorded) 20260831120000 migration.
--
-- Scope: orchid_problems only. No schema/care/taxonomy/retrieval/UI changes.
-- Each UPDATE is targeted by primary key (id) for precision and idempotency.
-- Transplant / repotting stress is NOT inserted here: it already exists in
-- live from the earlier partial application (verified: 31 problems total).

-- ---------------------------------------------------------------------------
-- Cymbidium ensifolium
-- ---------------------------------------------------------------------------
do $$ begin
  -- Anthracnose leaf spot
  if exists (select 1 from public.orchid_problems
             where id = '6feee38a-bade-4eca-b23f-d42f93fc1c0b'
               and problem_name = 'Anthracnose leaf spot') then
    update public.orchid_problems set treatment =
      'Remove and dispose of infected leaves away from the plant, improve air movement, avoid wetting foliage, and if the spotting spreads apply a suitable registered fungicide strictly per its label.'
      where id = '6feee38a-bade-4eca-b23f-d42f93fc1c0b';
  end if;

  -- Insufficient flowering
  if exists (select 1 from public.orchid_problems
             where id = '7ba3df06-0ab2-4c30-9d8b-2188e84650b0'
               and problem_name = 'Insufficient flowering') then
    update public.orchid_problems set treatment =
      'Increase light gradually to avoid scorch, reduce nitrogen-heavy feeding for the season before flowering, allow a cooler, drier rest, and let new growths harden before warm, heavier watering resumes.'
      where id = '7ba3df06-0ab2-4c30-9d8b-2188e84650b0';
  end if;

  -- Snails and slugs
  if exists (select 1 from public.orchid_problems
             where id = '002cc0b0-893a-42be-aa5c-69aaabb40e38'
               and problem_name = 'Snails and slugs') then
    update public.orchid_problems set treatment =
      'Remove snails and slugs by hand in the evening, set traps or use a suitable bait strictly per its label, keep the growing area tidy and dry, and check under the pot and leaves regularly.'
      where id = '002cc0b0-893a-42be-aa5c-69aaabb40e38';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Epidendrum radicans
-- ---------------------------------------------------------------------------
do $$ begin
  -- Aphids on buds
  if exists (select 1 from public.orchid_problems
             where id = 'f3ea9260-0373-42aa-9b82-dddd5c3d0098'
               and problem_name = 'Aphids on buds') then
    update public.orchid_problems set treatment =
      'Rinse aphids off with a gentle water stream, apply insecticidal soap strictly per its label, control the ants that farm aphids, and isolate the plant if the infestation is heavy.'
      where id = 'f3ea9260-0373-42aa-9b82-dddd5c3d0098';
  end if;

  -- Leaf yellowing overwater
  if exists (select 1 from public.orchid_problems
             where id = '6d1d2b7b-f13c-48d0-834b-678bccb74ead'
               and problem_name = 'Leaf yellowing overwater') then
    update public.orchid_problems set treatment =
      'Let the mix dry well between waterings, check the roots and repot into a fresh, free-draining medium if they are brown or mushy, and keep the new medium from staying soggy.'
      where id = '6d1d2b7b-f13c-48d0-834b-678bccb74ead';
  end if;

  -- Scale insects (Epidendrum row)
  if exists (select 1 from public.orchid_problems
             where id = '0f9f8e30-3a17-47f8-a87b-dc96c78c8fe2'
               and problem_name = 'Scale insects') then
    update public.orchid_problems set treatment =
      'Scrub off visible armored scales with a soft brush or fingertip, treat with horticultural oil strictly per its label, quarantine new plants, and improve airflow and hygiene.'
      where id = '0f9f8e30-3a17-47f8-a87b-dc96c78c8fe2';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Miltonia spectabilis
-- ---------------------------------------------------------------------------
do $$ begin
  -- Leaf tip browning
  if exists (select 1 from public.orchid_problems
             where id = '890a2f94-c1ae-4a12-9790-a2f1686f70eb'
               and problem_name = 'Leaf tip browning') then
    update public.orchid_problems set treatment =
      'Raise humidity, switch to soft or rain water, flush accumulated salts from the mix, and water before the medium dries out fully.'
      where id = '890a2f94-c1ae-4a12-9790-a2f1686f70eb';
  end if;

  -- Pseudobulb rot
  if exists (select 1 from public.orchid_problems
             where id = 'c84a7366-2160-44a8-908f-9b735843d68f'
               and problem_name = 'Pseudobulb rot') then
    update public.orchid_problems set treatment =
      'Cut away all rotted tissue with sterilized tools and dispose of it away from the plant, keep the plant drier, reduce watering, improve airflow, and keep water out of the leaf sheaths.'
      where id = 'c84a7366-2160-44a8-908f-9b735843d68f';
  end if;

  -- Red spider mites
  if exists (select 1 from public.orchid_problems
             where id = 'd3da51dd-2485-4503-b923-0cb6b5408160'
               and problem_name = 'Red spider mites') then
    update public.orchid_problems set treatment =
      'Rinse the foliage with water, raise humidity and airflow, and if mites persist treat with insecticidal soap or a registered miticide strictly per its label.'
      where id = 'd3da51dd-2485-4503-b923-0cb6b5408160';
  end if;
end $$;
