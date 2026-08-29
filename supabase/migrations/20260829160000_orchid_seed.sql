-- ============================================================================
-- Migration: orchid_seed
-- Purpose: Seed initial curated orchid knowledge into the knowledge base tables
--          created by 20260829150000_knowledge_base.sql.
--
-- Uses ONLY the existing tables:
--   * orchid_species
--   * orchid_care
--   * orchid_problems
--   * knowledge_sources
--
-- Notes:
--   * Inserts are idempotent. A unique index on orchid_species.scientific_name
--     enables ON CONFLICT (scientific_name) DO NOTHING — no existing data is
--     removed or overwritten. (Adds only an index on an existing column; no new
--     tables / no schema changes.)
--   * IDs are generated with gen_random_uuid(); orchid_care and orchid_problems
--     reference species_id via a CTE lookup by scientific_name.
-- ============================================================================

-- Unique lookup key for idempotent inserts (plain index, NOT a new table).
create unique index if not exists orchid_species_scientific_name_uidx
  on public.orchid_species (scientific_name);

-- ----------------------------------------------------------------------------
-- knowledge_sources
-- ----------------------------------------------------------------------------
insert into public.knowledge_sources (source_name, source_url, license, attribution)
select 'ORCHIA AI Curated Knowledge', null, 'Original curated data', 'ORCHIA AI'
where not exists (
  select 1 from public.knowledge_sources
  where source_name = 'ORCHIA AI Curated Knowledge'
);

-- ============================================================================
-- 1) Phalaenopsis amabilis — Moth Orchid
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Phalaenopsis amabilis';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Phalaenopsis amabilis', 'Phalaenopsis', 'amabilis', 'Orchidaceae',
       'The classic "Moon Orchid" — long arching inflorescences with large, pure-white flowers and a yellow or red lip. A widely grown epiphyte and parent of countless white hybrids.',
       'Lowland tropical rainforests; epiphytic on tree trunks and branches in warm, humid, shaded environments.',
       'Java to New Guinea, Indonesia, Philippines, and North-east Queensland (Australia).',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright indirect light; avoid direct midday sun.',
       'Water when the potting medium approaches dryness and roots turn silvery; about once every 5-7 days.',
       'High, 60-80%; add humidifier or humidity tray in dry rooms.',
       'Warm: 22-30°C day, 18-24°C night; avoid cold drafts.',
       'Fine-grade bark or sphagnum-based orchid mix with good drainage.',
       'Balanced orchid fertilizer 20-20-20 at half strength every 2 weeks during growth.',
       'Every 1-2 years after flowering, or when the medium decomposes.',
       'Usually once a year; spikes form after a slight night-time temperature drop (≈5°C difference).');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Root rot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Root rot', 'Brown/black mushy roots, wilting leaves despite watering, medium stays soggy.',
            'Overwatering, poor drainage, stale decomposed bark.',
            'Cut away rotted roots, allow to dry, repot into fresh bark, reduce watering.', 'high');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Crown rot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Crown rot', 'Soft, yellowing center leaves; rotting at the crown (area where leaves meet).',
            'Water trapped in the crown/leaf axils, low airflow, cool wet nights.',
            'Keep the crown dry, dab with fungicide, improve airflow, reduce humidity at leaf junction.', 'high');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Bud blast') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Bud blast', 'Flower buds turn yellow/brown and drop before opening.',
            'Sudden temperature or humidity changes, drafts, underwatering during bud development, ethylene.',
            'Stabilize environment, avoid drafts, keep even moisture, keep away from ripening fruit.', 'medium');
  end if;
end $$;

-- ============================================================================
-- 2) Phalaenopsis aphrodite
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Phalaenopsis aphrodite';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Phalaenopsis aphrodite', 'Phalaenopsis', 'aphrodite', 'Orchidaceae',
       'A graceful moth orchid with white, rounded petals and a contrasting yellow or purple-tinged lip; native to the tropical Philippines and Taiwan. Popular in hybrid breeding and as a houseplant.',
       'Tropical and subtropical forests; epiphytic on shaded trunks and branches in warm, humid air.',
       'Philippines, Taiwan, and islands of the West Pacific.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright, filtered indirect light; protect from hot midday sun.',
       'Water when the medium dries and roots turn silvery, roughly every 5-8 days.',
       'High, 60-75%; tolerate normal room humidity with a humidity tray.',
       'Warm-temperate: 20-30°C day, 16-22°C night during growth.',
       'Coarse bark or bark-perlite mix with excellent drainage.',
       'Dilute balanced orchid feed (20-20-20) every 2 weeks in active growth.',
       'Every 1-2 years after bloom or when bark decomposes.',
       'Spikes after a cool night drop; flowers persist for 2-3 months.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Leaf tip necrosis') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Leaf tip necrosis', 'Brown/black tips on mature leaves that slowly spread inward.',
            'Salt build-up from over-fertilizing, low humidity, or stressed roots.',
            'Flush the pot with clean water, reduce fertilizer, raise humidity.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Spider mites') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Spider mites', 'Fine webbing, stippled/pale leaf surfaces, tiny moving dots.',
            'Dry, warm air and low humidity favour mite outbreaks.',
            'Raise humidity, wipe leaves, apply insecticidal soap or neem oil.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Crown rot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Crown rot', 'Soft yellowing center leaves and mushiness at the crown.',
            'Water pooled in the crown, low ventilation, cool nights.',
            'Keep crown dry, apply fungicide, improve airflow after watering.', 'high');
  end if;
end $$;

-- ============================================================================
-- 3) Dendrobium nobile
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Dendrobium nobile';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Dendrobium nobile', 'Dendrobium', 'nobile', 'Orchidaceae',
       'A deciduous-type dendrobium with upright pseudobulbs and fragrant white-to-pink flowers with a dark purple lip. Blooms along the nodes of mature canes; classic window-sill orchid.',
       'Cool-to-warm broadleaf forests, often on mossy rocks and tree branches at moderate altitude.',
       'Himalaya foothills (Nepal, Bhutan), Northeast India, Myanmar, Thailand, and southern China.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright but diffuse light; some direct morning sun is welcome.',
       'Water frequently during active growth; reduce drastically in winter rest — allow canes to stay fairly dry.',
       'Moderate to high, 50-70%; good airflow is important.',
       'Grow 20-28°C; give a cool, dry winter rest (10-15°C) to trigger flowering.',
       'Fine bark or bark-perlite; can grow on slabs with moss.',
       'High-nitrogen feed during spring growth; switch to high-phosphorus at autumn hardening.',
       'Every 2-3 years or when medium breaks down; repot in spring.',
       'Flowers from nodes of mature, previous-year canes after a cool dry rest.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Wrinkled pseudobulbs') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Wrinkled pseudobulbs', 'Shriveled, accordion-like canes with weak new growth.',
            'Insufficient water during growth or root damage.',
            'Water more regularly during growth season, check roots, repot if medium is stale.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Mealybugs') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Mealybugs', 'White cottony clusters in leaf axils and under canes, sticky honeydew.',
            'Hitchhiked on new plants, warm sheltered spots, low air movement.',
            'Remove with alcohol swabs, apply insecticidal soap, isolate plant.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Failure to bloom') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Failure to bloom', 'Healthy growth but no flower buds at nodes.',
            'No cool/dry winter rest, excess nitrogen, inadequate light.',
            'Provide cooler drier rest in winter, increase light, reduce nitrogen, wait for autumn.', 'medium');
  end if;
end $$;

-- ============================================================================
-- 4) Cattleya labiata
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Cattleya labiata';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Cattleya labiata', 'Cattleya', 'labiata', 'Orchidaceae',
       'The autumn-blooming "queen of orchids", with large fragrant lavender-to-mauve flowers and a rich magenta lip with a yellow throat. Bold pseudobulbs carrying one or two leathery leaves.',
       'Seasonally dry tropical forests and exposed rocky slopes in northeastern Brazil.',
       'Northeast Brazil (Ceará, Pernambuco, Alagoas); widely naturalized in cultivation.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright light with some direct sun; Cattleyas need high light to bloom well.',
       'Water thoroughly when the medium approaches dryness; allow a distinct dry-out between waterings, less in winter.',
       'Moderate to high, 50-70%; ensure good air movement over the leaves.',
       'Warm-intermediate: 22-30°C day; prefer a 5-8°C cooler night.',
       'Coarse bark or large bark-perlite mix with excellent drainage.',
       'Balanced feed at half to quarter strength weekly during active growth; reduce in rest.',
       'Every 2-3 years when the plant overgrows its pot; repot after flowering.',
       'One or two flowering periods a year; buds form on leading new growths.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Black rot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Black rot', 'Soft black water-soaked lesions spreading fast on leaves and pseudobulbs.',
            'Damp cool conditions, poor airflow, prolonged leaf wetness.',
            'Cut out infected tissue, apply fungicide, improve ventilation, reduce leaf wetting.', 'high');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Cattleya scale') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Cattleya scale', 'Brown/white armored scale insects on leaves and sheaths, yellowing foliage.',
            'Dirty environment, low airflow, brought in on new plants.',
            'Scrape off scales, treat with horticultural oil, isolate, improve hygiene.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Sheath / bud failure') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Sheath / bud failure', 'Sheath turns brown and buds abort or fail to open.',
            'Water on buds, temperature swings, root stress, insufficient light.',
            'Keep buds dry, stabilize temperature, check roots, boost light gradually.', 'medium');
  end if;
end $$;

-- ============================================================================
-- 5) Vanda coerulea
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Vanda coerulea';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Vanda coerulea', 'Vanda', 'coerulea', 'Orchidaceae',
       'The Blue Vanda — striking azure-blue to violet tessellated flowers on tall monopodial stems. Grows best bare-root in baskets with long, airy aerial roots.',
       'Cool, open, semi-deciduous forests on exposed limestone outcrops at higher elevations.',
       'Northeast India (Khasi and Jaintia Hills) and adjacent Myanmar.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Very bright light, up to strong morning sun; needs high light to flower.',
       'Water daily in warm weather — Vanda roots demand constant air around them; never let the root mass dry fully for long.',
       'High, 70-85%; provide frequent misting, especially in dry warm air.',
       'Intermediate-coole: 20-27°C day, 14-20°C night; tolerates cooler air than most Vandas.',
       'None — grow bare-root in a basket or mount; no pot medium.',
       'Feed weekly during growth with a balanced or high-phosphorus formula misted to the roots.',
       'Repot rarely; only enlarge the basket or refresh mounts when overgrown.',
       'Blooms from leaf axils opposite to the newest leaves, usually once or twice a year.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Sunburn') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Sunburn', 'Pale, yellow, or bleached patches on leaves exposed to intense light.',
            'Too much direct midday sun without acclimatization.',
            'Move to filtered light, rebuild exposure gradually, increase humidity.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Root collapse') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Root collapse', 'Dry, brittle, or mushy roots; leaves wilt and shrivel.',
            'Inconsistent watering, root rot from poor air, or salt build-up.',
            'Adjust watering to daily in heat, improve air flow, flush salts, repot into a clean basket.', 'high');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Bacterial leaf spot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Bacterial leaf spot', 'Water-soaked brown spots with yellow halos that enlarge and coalesce.',
            'Splashing water, high humidity with poor airflow, wounds.',
            'Remove affected leaves, improve circulation, avoid wetting foliage, apply copper fungicide.', 'medium');
  end if;
end $$;

-- ============================================================================
-- 6) Paphiopedilum insigne
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Paphiopedilum insigne';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Paphiopedilum insigne', 'Paphiopedilum', 'insigne', 'Orchidaceae',
       'The Lady''s Slipper orchid — a hardy, often terrestrial slipper orchid with glossy green strappy leaves and a single waxy flower, greenish with white dorsal sepal and a prominent pouch (lip).',
       'Humid, shaded montane forests, often growing in leaf litter on limestone cliffs.',
       'Northeast India and the eastern Himalayas; one of the hardiest paphiopedilums in cultivation.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Low to medium, shaded light; never direct sun — leaves burn easily.',
       'Keep the medium evenly moist but not soggy; water 1-2 times a week, reduce in winter.',
       'High, 60-80%; place over a humidity tray.',
       'Intermediate-cool: 16-24°C; dislikes heat above 27°C for long.',
       'Fine bark, perlite, and sphagnum mix; often grown nearly terrestrial.',
       'Weak balanced feed every 2-3 weeks during growth; minimal in cool rest.',
       'Every 1-2 years in spring when the mix decomposes.',
       'Flowers in autumn to winter; new growths produce one bloom at a time.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Crown / leaf notching') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Crown / leaf notching', 'New leaves come out malformed, notched, or stunted with dead tissue at the base.',
            'Calcium deficiency or low humidity during new-leaf formation.',
            'Add calcium, keep humidity high, avoid cold drafts during growth.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Root rot (soggy medium)') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Root rot (soggy medium)', 'Yellowing base, wilting but wet medium, brown mushy roots.',
            'Overwatering, dense degraded medium, poor drainage.',
            'Reduce watering, repot in fresh airy mix, trim rotted roots.', 'high');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Aphid infestation') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Aphid infestation', 'Clusters of soft green/black insects on buds and new growth, sticky honeydew.',
            'Warm greenhouse, abundant new growth, low predator numbers.',
            'Wash off, apply insecticidal soap, attract/import ladybirds.', 'low');
  end if;
end $$;

-- ============================================================================
-- 7) Oncidium flexuosum
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Oncidium flexuosum';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Oncidium flexuosum', 'Oncidium', 'flexuosum', 'Orchidaceae',
       'A yellow dancing-lady orchid — tall branching inflorescences bearing many small yellow flowers with brown marks and a large fringed lip. Easy, heat-tolerant, floriferous.',
       'Warm, open lowlands and seasonal forests, epiphytic in bright airy positions.',
       'Brazil (coastal and eastern regions) and Paraguay.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright, filtered light; some morning sun; shade from strong midday heat.',
       'Water when the medium is almost dry; allow a good dry-out, less in winter rest.',
       'Moderate, 50-70%; tolerates normal household humidity.',
       'Warm: 22-30°C day, 16-20°C night; grow warm year-round.',
       'Fine-to-medium bark or bark-perlite mix.',
       'Balanced feed every 2 weeks during active growth.',
       'Every 1-2 years when crowded or medium breaks down.',
       'Spring to summer; new growths mature then produce arching flower spikes.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Pseudo-bulb dehydration') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Pseudo-bulb dehydration', 'Wrinkled, shrunken pseudobulbs and limp leaves.',
            'Underwatering during growth, weak roots, too hot dry air.',
            'Water consistently in growth, check roots, increase humidity.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Bud drop on spikes') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Bud drop on spikes', 'Flower buds yellow, shrivel, and fall before opening.',
            'Dry air, underwatering, sudden temperature swings during spike development.',
            'Stabilize environment, maintain moisture, avoid drafts near spikes.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Scale insects') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Scale insects', 'Small brown waxy bumps along leaves and pseudobulbs, sticky deposits.',
            'Low airflow, dense growth, brought in on other plants.',
            'Scrape off, treat with horticultural oil, prune dense growth, improve airflow.', 'medium');
  end if;
end $$;

-- ============================================================================
-- 8) Cymbidium ensifolium
-- ============================================================================
do $$
declare v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Cymbidium ensifolium';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, source)
    values
      ('Cymbidium ensifolium', 'Cymbidium', 'ensifolium', 'Orchidaceae',
       'The Sword-Leaf Cymbidium — an upright, warm-tolerant cymbidium with narrow dark-green leaves and fragrant flowers, often greenish-yellow with red markings and a distinctive lip. Blooms in summer to autumn.',
       'Open grassy hillsides, woodland edges, and rocky outcrops in warm subtropical regions.',
       'Southern China, Taiwan, Japan (Ryukyus), and Southeast Asia.',
       'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright, filtered light; some morning sun; more light in cooler months.',
       'Water regularly during active growth, keep evenly moist; reduce but do not dry fully in winter.',
       'Moderate, 50-70%; good air circulation avoids spotting.',
       'Warm-tolerant: 20-30°C day; can take a cooler rest in winter to harden buds.',
       'Fine bark, perlite, and sphagnum mix; likes good drainage.',
       'Balanced feed every 2 weeks in growth; higher phosphorus in late summer.',
       'Every 1-2 years in spring when crowded or medium breaks down.',
       'Summer to autumn; each mature new growth may carry a short arching raceme.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Anthracnose leaf spot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Anthracnose leaf spot', 'Irregular brown/black sunken spots with yellow margins on leaves.',
            'High humidity with poor airflow, splashing water, crowded growth.',
            'Remove infected leaves, improve air movement, avoid wetting foliage, apply fungicide.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Insufficient flowering') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Insufficient flowering', 'Vigorous leaf growth but few or no flower spikes.',
            'Insufficient light, excess nitrogen, no seasonal rest.',
            'Increase light, reduce nitrogen, allow a dryish cool rest, harden growths.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Snails and slugs') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Snails and slugs', 'Irregular chewed holes and silvery slime trails on leaves and buds.',
            'Moist shady spots, dense potting, outdoor contact.',
            'Remove by hand, set traps/bait, keep area tidy and dry.', 'low');
  end if;
end $$;

-- ============================================================
-- Species 9: Miltonia spectabilis
-- ============================================================
do $$
declare
  v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Miltonia spectabilis';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, image_url, source)
    values
      ('Miltonia spectabilis', 'Miltonia', 'spectabilis', 'Orchidaceae',
       'Brazilian pansy orchid, prized for its large, flat, boldly coloured flowers with a velvety lip.',
       'Epiphytic in seasonally wet, warm coastal forests in south-eastern Brazil, usually on well-drained trees.',
       'Brazil (Rio de Janeiro and adjacent coastal states).',
       null, 'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Bright, filtered light but keep cooler than many orchids; avoid harsh midday sun.',
       'Water regularly to keep moist in growth, never let the roots stay soggy.',
       'High, 60-80%; thrives in a humid glasshouse or on a humidity tray.',
       'Cool-intermediate: about 18-24°C days with a clear cooler night drop; does not like heat.',
       'Fine bark or sphagnum-heavy mix that stays evenly moist; good drainage.',
       'Balanced feed every 2 weeks during active growth; stop as new growths mature.',
       'Every 2 years in spring, when the medium breaks down.',
       'Late summer to autumn; flowers last several weeks.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Pseudobulb rot') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Pseudobulb rot', 'Soft, yellowing, collapsing new growths and mushy pseudobulbs.',
            'Overwatering, poor air circulation, water trapped in leaf sheaths.',
            'Cut away rotted tissue, dry the plant, reduce watering, improve airflow.', 'high');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Leaf tip browning') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Leaf tip browning', 'Dry brown tips on leaves, stunted new growth.',
            'Low humidity, hard or over-fertilised water, sudden dryness.',
            'Raise humidity, use soft water, flush salts, water before the mix dries out fully.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Red spider mites') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Red spider mites', 'Fine stippling and pale mottling of leaves with fine webbing.',
            'Hot, dry, still air; stressed plants.',
            'Rinse foliage, raise humidity, improve airflow, apply miticide if heavy.', 'medium');
  end if;
end $$;

-- ============================================================
-- Species 10: Epidendrum radicans
-- ============================================================
do $$
declare
  v_id uuid;
begin
  select id into v_id from public.orchid_species where scientific_name = 'Epidendrum radicans';
  if v_id is null then
    insert into public.orchid_species
      (scientific_name, genus, species_name, family, description, habitat, distribution, image_url, source)
    values
      ('Epidendrum radicans', 'Epidendrum', 'radicans', 'Orchidaceae',
       'Reed-stem orchid (ground/Epidendrum) producing clusters of bright orange to red flowers on tall cane-like growths.',
       'Terrestrial on roadsides, rocky slopes and open woodland margins where it gets sun and seasonal rain.',
       'Mexico through Central America to northern South America; naturalised in Florida and the Caribbean.',
       null, 'ORCHIA AI Curated Knowledge')
    returning id into v_id;
  end if;

  if not exists (select 1 from public.orchid_care where species_id = v_id) then
    insert into public.orchid_care
      (species_id, light, watering, humidity, temperature, substrate, fertilizer, repotting, flowering)
    values
      (v_id,
       'Full sun to bright filtered light; more than most orchids, but protect from the hottest noon.',
       'Water well when actively growing; allow the mix to become drier between waterings.',
       'Moderate, 40-60%; tolerant of ordinary household humidity.',
       'Warm: 20-30°C day, tolerates a mild cool night; hardy, forgiving of temperature swings.',
       'Well-drained mix of bark, perlite and some sphagnum; also grows fine in soil-like media.',
       'High-nitrogen but balanced feed weekly in growth, every 2 weeks when cooler.',
       'Divide and pot fresh every 1-2 years as the reed canes multiply.',
       'Can flower almost year-round; clusters open from the tips of new growths.');
  end if;

  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Aphids on buds') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Aphids on buds', 'Clusters of small green insects and sticky honeydew on buds and new growth.',
            'Soft young growth, ants farming aphids, warm still air.',
            'Rinse with water, apply insecticidal soap, control ants.', 'low');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Leaf yellowing overwater') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Leaf yellowing overwater', 'Yellowing lower leaves and soft mushy roots.',
            'Keeping the mix constantly wet, poor drainage, cool wet roots.',
            'Let the mix dry between waterings, repot in a free-draining medium.', 'medium');
  end if;
  if not exists (select 1 from public.orchid_problems where species_id = v_id and problem_name = 'Scale insects') then
    insert into public.orchid_problems (species_id, problem_name, symptoms, possible_causes, treatment, severity)
    values (v_id, 'Scale insects', 'Small brown raised shells on canes and leaf undersides.',
            'Overcrowding, low airflow, garden-contaminated plants.',
            'Scrub off, apply horticultural oil, quarantine new plants.', 'medium');
  end if;
end $$;















