import { supabase } from '@/integrations/supabase/client';

// ============================================================================
// orchidKnowledgeService — client-side retrieval layer over the ORCHIA
// Knowledge Base (orchid_species / orchid_care / orchid_problems).
// It is intentionally read-only and does NOT alter any AI provider or the
// Supabase schema. Search is scoped to scientific_name and genus.
// ============================================================================

export interface OrchidSpeciesRow {
  id: string;
  scientific_name: string;
  genus: string | null;
  species_name: string | null;
  family: string | null;
  description: string | null;
  habitat: string | null;
  distribution: string | null;
  image_url: string | null;
  source: string | null;
}

export interface OrchidCareRow {
  species_id: string;
  light: string | null;
  watering: string | null;
  humidity: string | null;
  temperature: string | null;
  substrate: string | null;
  fertilizer: string | null;
  repotting: string | null;
  flowering: string | null;
}

export interface OrchidProblemRow {
  /** Present in the live schema (uuid pk); kept optional for read-only typing. */
  id?: string;
  species_id: string;
  problem_name: string;
  symptoms: string | null;
  possible_causes: string | null;
  treatment: string | null;
  severity: string | null;
}

export interface OrchidKnowledge {
  species: OrchidSpeciesRow | null;
  care: OrchidCareRow | null;
  problems: OrchidProblemRow[];
  /**
   * Optional compact reference row(s) that co-ranked with the primary `species`
   * (used for genus searches). Rendered as short lines, never a full dump.
   * This is additive and non-breaking: existing callers ignore it.
   */
  relatedSpecies?: { scientific_name: string; genus: string | null }[];
  /**
   * Which retrieval tier produced this result. Used for QA/debug and for the
   * compact related-species annotation; not rendered to the end user.
   */
  matchedBy?:
    | 'scientific_name'
    | 'species_name'
    | 'synonym'
    | 'genus'
    | 'problem'
    | 'description';
}

/**
 * Search the ORCHIA Knowledge Base using deterministic, tiered ranking.
 *
 * Priority (highest first):
 *   1. exact scientific_name
 *   2. exact species_name
 *   3. synonym (existing `orchid_species.synonyms` text[] via array containment)
 *   4. exact genus (preferring a species that actually has care/problems)
 *   5. real orchid_problem / symptom match (problem fields, not description)
 *   6. guarded description fallback — only for name-shaped queries
 *
 * Returns an `OrchidKnowledge` for the single best match (with linked care +
 * problems) or `null` when nothing reliable is found / on any error (fail-open).
 * When the match is genus-level, a compact `relatedSpecies` reference list is
 * attached so the caller can show several candidates without a huge context.
 */
export async function searchOrchidKnowledge(query: string): Promise<OrchidKnowledge | null> {
  const q = (query || '').trim();
  if (!q) return null;

  // Run independent exact-match tiers together, but retain deterministic
  // priority when selecting a result.
  if (tokenize(q).length <= 2) {
    const [byScientific, bySpeciesName, bySynonym, genusCandidates] = await Promise.all([
      findSpeciesByExact('scientific_name', q),
      findSpeciesByExact('species_name', q),
      findSpeciesBySynonym(q),
      findSpeciesByExactGenus(q),
    ]);
    if (byScientific) return enrichSpecies(byScientific, 'scientific_name');
    if (bySpeciesName) return enrichSpecies(bySpeciesName, 'species_name');
    if (bySynonym) return enrichSpecies(bySynonym, 'synonym');
    if (genusCandidates?.length) return enrichGenus(genusCandidates);
  }

  // Natural-language questions often contain a plant name plus care words.
  // Search a few meaningful name candidates exactly before broad problem search.
  for (const candidate of extractNameCandidates(q)) {
    const [scientific, speciesName, synonym, genus] = await Promise.all([
      findSpeciesByExact('scientific_name', candidate),
      findSpeciesByExact('species_name', candidate),
      findSpeciesBySynonym(candidate),
      findSpeciesByExactGenus(candidate),
    ]);
    if (scientific) return enrichSpecies(scientific, 'scientific_name');
    if (speciesName) return enrichSpecies(speciesName, 'species_name');
    if (synonym) return enrichSpecies(synonym, 'synonym');
    if (genus?.length) return enrichGenus(genus);
  }

  const problemMatch = await findProblemMatch(q);
  if (problemMatch) return enrichSpecies(problemMatch.species, 'problem');

  // Fuzzy description fallback is limited to a single capitalized Latin genus.
  // Never run broad description scans for natural-language or symptom phrases.
  if (/^[A-Z][a-z]+$/.test(q)) {
    const nameShape = await findNameShaped(q);
    if (nameShape) return enrichSpecies(nameShape, 'description');
  }

  return null;
}

/**
 * Pick a single, deterministic best row: prefer a curated (care-bearing) source,
 * then alphabetical by scientific_name. Used to avoid a random LIMIT-1 result.
 */
function pickBest<T extends { scientific_name: string; source?: string | null }>(rows: T[]): T | null {
  if (!rows || rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => {
    const aCurated = (a.source ?? '').toLowerCase().includes('curated') ? 1 : 0;
    const bCurated = (b.source ?? '').toLowerCase().includes('curated') ? 1 : 0;
    if (aCurated !== bCurated) return bCurated - aCurated;
    return (a.scientific_name || '').localeCompare(b.scientific_name || '');
  });
  return sorted[0];
}

/** Load care + problems for a species and build the final OrchidKnowledge. */
async function enrichSpecies(
  species: OrchidSpeciesRow,
  matchedBy: NonNullable<OrchidKnowledge['matchedBy']>
): Promise<OrchidKnowledge> {
  const [careRes, problemsRes] = await Promise.all([
    supabase.from('orchid_care').select('*').eq('species_id', species.id).maybeSingle(),
    supabase.from('orchid_problems').select('*').eq('species_id', species.id).limit(6),
  ]);
  return {
    species,
    care: careRes.error ? null : ((careRes.data as unknown as OrchidCareRow) || null),
    problems: problemsRes.error ? [] : ((problemsRes.data || []) as unknown as OrchidProblemRow[]),
    matchedBy,
  };
}

/** Genus result: best species + a compact list of other species in the genus. */
async function enrichGenus(candidates: OrchidSpeciesRow[]): Promise<OrchidKnowledge | null> {
  const best = pickBest(candidates);
  if (!best) return null;
  const base = await enrichSpecies(best, 'genus');
  const relatedSpecies = candidates
    .filter((c) => c.id !== best.id)
    .sort((a, b) => (a.scientific_name || '').localeCompare(b.scientific_name || ''))
    .slice(0, 4)
    .map((c) => ({ scientific_name: c.scientific_name, genus: c.genus }));
  return { ...base, relatedSpecies };
}

/** Exact (case-insensitive) match on a single species column. */
async function findSpeciesByExact(
  column: 'scientific_name' | 'species_name',
  value: string
): Promise<OrchidSpeciesRow | null> {
  if (!value) return null;
  const { data, error } = await supabase
    .from('orchid_species')
    .select('*')
    .ilike(column, value)
    .limit(10)
    .order('scientific_name');

  if (error) {
    console.warn('[ORCHIA Knowledge] exact search error:', error.message);
    return null;
  }
  const rows = (data || []) as unknown as OrchidSpeciesRow[];
  return pickBest(rows);
}

/**
 * M23.8 — find a species whose `synonyms` (text[]) array contains a case-insensitive
 * exact element match. Uses PostgREST's jsonb containment on the text[] column,
 * so only a genuine synonym hits — no partial/LIKE false positives.
 */
async function findSpeciesBySynonym(value: string): Promise<OrchidSpeciesRow | null> {
  if (!value) return null;
  const { data, error } = await supabase
    .from('orchid_species')
    .select('*')
    .contains('synonyms', [value])
    .limit(10)
    .order('scientific_name');

  if (error) {
    console.warn('[ORCHIA Knowledge] synonym search error:', error.message);
    return null;
  }
  const rows = (data || []) as unknown as OrchidSpeciesRow[];
  return pickBest(rows);
}

/**
 * Genus lookup returning all species (deterministic, curated-first ordering
 * happens later in enrichGenus via pickBest).
 */
async function findSpeciesByExactGenus(genus: string): Promise<OrchidSpeciesRow[] | null> {
  const { data, error } = await supabase
    .from('orchid_species')
    .select('*')
    .eq('genus', genus)
    .limit(5)
    .order('scientific_name');

  if (error) {
    console.warn('[ORCHIA Knowledge] genus search error:', error.message);
    return null;
  }
  const rows = (data || []) as unknown as OrchidSpeciesRow[];
  return rows.length ? rows : null;
}

/**
 * Split a free-text query into lower-cased, punctuation-stripped tokens.
 * Used by problem and guarded description searches.
 */
function tokenize(input: string): string[] {
  return (input || '')
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}_-]+/u)
    .filter((tk) => tk.length > 0);
}

// Remove common question/care words so a query such as
// "Чем удобрять пафиопедилум?" searches the plant name, not "удобрять".
const KNOWLEDGE_QUERY_STOP_WORDS = new Set([
  'чем', 'как', 'что', 'где', 'когда', 'почему', 'можно', 'нужно', 'надо',
  'для', 'это', 'этот', 'эта', 'эти', 'моя', 'мой', 'мои', 'орхидея', 'орхидеи',
  'удобрять', 'удобрение', 'удобрения', 'поливать', 'полив', 'пересадить',
  'пересадка', 'растет', 'растёт', 'цветет', 'цветёт', 'цветение', 'уход',
  'болеет', 'листья', 'корни', 'субстрат', 'температура', 'влажность',
  'which', 'what', 'when', 'where', 'why', 'how', 'can', 'should', 'the',
  'for', 'with', 'orchid', 'orchids', 'care', 'water', 'watering', 'fertilizer',
  'fertilize', 'repot', 'repotting', 'grow', 'growing',
]);

function extractNameCandidates(query: string): string[] {
  return [...new Set(tokenize(query).filter((token) =>
    token.length >= 4 && !KNOWLEDGE_QUERY_STOP_WORDS.has(token)
  ))].slice(0, 3);
}

/**
 * M23.8 — guarded, deterministic description fallback for NAME-Shaped queries
 * (e.g. "Phal species", a misspelled genus). Returns null when the query does
 * not look like a botanical name or only short/noise tokens remain, so a phrase
 * like "root rot" can never randomly collide with a species description.
 */
async function findNameShaped(query: string): Promise<OrchidSpeciesRow | null> {
  const tokens = tokenize(query);
  if (tokens.length === 0) return null;

  // A botanical name is "Word[…] word" — require >= 2 words, or a single
  // capitalized-looking token (genus). Pure symptom phrases won't look like names.
  const looksLikeName =
    tokens.length >= 2 ||
    (/^[A-Z]/.test(query.trim()) && /^[A-Z][a-z]+$/.test(tokens[0]));
  if (!looksLikeName) return null;

  const meaningful = tokens.filter((tk) => tk.length >= 4);
  if (meaningful.length === 0) return null;

  const probe = [...meaningful].sort((a, b) => b.length - a.length).slice(0, 3);
  let best: OrchidSpeciesRow | null = null;
  for (const tk of probe) {
    const g = escapeLiteral(tk);
    const gSub = `*${g}*`;
    const { data, error } = await supabase
      .from('orchid_species')
      .select('*')
      .or(
        `scientific_name.ilike.${gSub},genus.ilike.${gSub},species_name.ilike.${gSub},description.ilike.${gSub}`
      )
      .limit(10)
      .order('scientific_name');
    if (!error && (data || []).length > 0) {
      const rows = (data || []) as unknown as OrchidSpeciesRow[];
      const curatedCand = rows.filter((r) => (r.source || '').toLowerCase().includes('curated'));
      if (curatedCand.length > 0) return pickBest(curatedCand);
      if (!best) best = pickBest(rows);
    }
  }
  return best;
}

/**
 * M23.8 — search orchid_problems by problem_name / symptoms / possible_causes /
 * treatment (exact real schema fields). Returns the single best row (exact
 * problem_name beats symptom text match), or null when only a weak/description
 * keyword happened to appear.
 */
async function findProblemsByTerm(
  needle: string,
  rawTokens: string[]
): Promise<OrchidProblemRow | null> {
  const len = needle.length;
  const g = (x: string) => escapeLiteral(x);

  // 1. Exact problem_name (deterministic priority).
  const { data: nameHits, error: nameErr } = await supabase
    .from('orchid_problems')
    .select('*')
    .ilike('problem_name', needle)
    .order('severity');

  if (nameErr) {
    console.warn('[ORCHIA Knowledge] problem_name search error:', nameErr.message);
    return null;
  }
  const nameRows = (nameHits || []) as unknown as OrchidProblemRow[];
  if (nameRows.length > 0) return nameRows[0];

  // 2. Substring match on a meaningful multi-char needle (min length 4)
  // appearing verbatim in symptoms / possible_causes / treatment.
  if (len >= 4) {
    const sub = `*${g(needle)}*`;
    const { data: symHits, error: symErr } = await supabase
      .from('orchid_problems')
      .select('*')
      .or(`symptoms.ilike.${sub},possible_causes.ilike.${sub},treatment.ilike.${sub}`)
      .order('severity');
    if (!symErr && (symHits || []).length > 0) {
      const hit = (symHits as unknown as OrchidProblemRow[])[0];
      const hay = [hit.symptoms, hit.possible_causes, hit.treatment].filter(Boolean).join(' ').toLocaleLowerCase();
      if (needle.toLocaleLowerCase().length >= 4 && hay.includes(needle.toLocaleLowerCase())) return hit;
      return null;
    }
  }

  // 3. Multiple meaningful tokens present in the same problem row (min 2),
  // including a meaningful token of length >= 4. Helps RU free-text queries.
  // Count per-token matches (a unique row matching >= 2 distinct tokens), so the
  // multi-token tier is not defeated by result de-duplication across tokens.
  const byTokenRow = new Map<string, Map<string, OrchidProblemRow>>();
  // Only tokens >=4 chars contribute to the confidence score below. Query them
  // concurrently (bounded to eight) instead of serially waiting on each request.
  const meaningfulTokens = [...new Set(rawTokens.filter((tk) => tk.length >= 4))].slice(0, 8);
  const tokenResults = await Promise.all(meaningfulTokens.map(async (tk) => {
    const t = tk.toLocaleLowerCase();
    const tkSub = `*${g(tk)}*`;
    const { data: rows, error } = await supabase
      .from('orchid_problems')
      .select('*')
      .or(`problem_name.ilike.${tkSub},symptoms.ilike.${tkSub},possible_causes.ilike.${tkSub},treatment.ilike.${tkSub}`)
      .limit(30);
    return { token: t, rows: error ? [] : ((rows || []) as unknown as OrchidProblemRow[]) };
  }));
  for (const { token, rows } of tokenResults) {
    const tokenMap = byTokenRow.get(token) || new Map<string, OrchidProblemRow>();
    for (const r of rows) tokenMap.set(r.id as string, r);
    byTokenRow.set(token, tokenMap);
  }

  // Deterministic ordering for tie-breaking: severity rank then id.
  const severityRank: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const rankRow = (a: OrchidProblemRow) => {
    const s = String(a.severity || '').toLocaleLowerCase();
    const rank = severityRank[s] ?? 3;
    return `${rank}_${String(a.id ?? '')}`;
  };

  // Collect every candidate row once, then score it by how many distinct
  // meaningful tokens(>=4 chars) from the query land in that same row.
  const rowIndex = new Map<string, OrchidProblemRow>();
  for (const tokenMap of byTokenRow.values()) for (const [idString, row] of tokenMap) if (!rowIndex.has(idString)) rowIndex.set(idString, row);

  let best: OrchidProblemRow | null = null;
  let bestMeaningful = 0;
  for (const [idString, row] of rowIndex) {
    const meaningfulHits = rawTokens.filter((tk) => {
      const t = tk.toLocaleLowerCase();
      const tokenMap = byTokenRow.get(t);
      if (t.length < 4 || !tokenMap || !tokenMap.has(idString)) return false;
      return [row.problem_name, row.symptoms, row.possible_causes, row.treatment].filter(Boolean).some((f) =>
        String(f).toLocaleLowerCase().includes(t));
    }).length;
    if (meaningfulHits >= 2 && meaningfulHits >= bestMeaningful) {
      if (meaningfulHits > bestMeaningful || rankRow(row) < rankRow(best!)) {
        bestMeaningful = meaningfulHits;
        best = row;
      }
    }
  }
  if (best) return best;

  // 4. No confident problem match.
  return null;
}

/**
 * M23.8 — problem-diagnosis branch of the retrieval. Searches `orchid_problems`
 * using real schema fields (problem_name / symptoms / possible_causes /
 * treatment), then resolves the owning species — without ever inventing care or
 * pulling random species just because a keyword appears in a description.
 */
async function findProblemMatch(query: string): Promise<{ species: OrchidSpeciesRow } | null> {
  const needle = (query || '').trim();
  if (!needle) return null;
  const tokens = tokenize(needle);
  const problem = await findProblemsByTerm(needle, tokens);
  if (!problem) return null;

  const { data, error } = await supabase
    .from('orchid_species')
    .select('*')
    .eq('id', problem.species_id)
    .maybeSingle();
  if (error || !data) return null;
  return { species: data as unknown as OrchidSpeciesRow };
}

/**
 * M23.2 — compact, FAIL-OPEN retrieval helper for the AI Doctor pipeline.
 * Wraps searchOrchidKnowledge + buildOrchidKnowledgeContext into a single call
 * that queries the Knowledge Base by species (exact match) and, if nothing was
 * found, falls back to searching the natural-language symptom/description text.
 *
 * Returns a short, prompt-ready string of reference material to hand Gemini, or
 * null when nothing relevant exists (or the Knowledge Base is unavailable/empty).
 * Returning null keeps the existing AI flow 100% unchanged — never a hard failure.
 */
export interface KnowledgeRetrievalInput {
  /** Scientific name / genus of the plant, when a collection plant is selected. */
  species?: string | null;
  /** Free-form user symptom description (used as a fallback search term). */
  symptoms?: string;
  /** UI locale used to localize the human-readable labels in the context. */
  language?: 'ru' | 'en';
}

export async function fetchKnowledgeContext(input: KnowledgeRetrievalInput): Promise<string | null> {
  const speciesTerm = (input.species || '').trim();
  const symptomsTerm = (input.symptoms || '').trim();
  const language: 'ru' | 'en' = input.language === 'ru' ? 'ru' : 'en';

  try {
    // 1. Prefer the species name (highest precision for care/diagnosis by kind).
    if (speciesTerm) {
      const kb = await searchOrchidKnowledge(speciesTerm);
      if (kb) return buildOrchidKnowledgeContext(kb, language);
    }
    // 2. Fall back to the symptom text (matches genus/common names inside it).
    if (symptomsTerm) {
      const kb = await searchOrchidKnowledge(symptomsTerm);
      if (kb) return buildOrchidKnowledgeContext(kb, language);
    }
  } catch (err) {
    // Fail-open: retrieval errors must never break the AI Doctor consultation.
    console.warn('[ORCHIA Knowledge] fetchKnowledgeContext error:', err);
    return null;
  }

  return null;
}

/**
 * Build a compact, stringified knowledge context for the AI prompt.
 * Only the matched records are included — never the whole database.
 * Content is localized deterministically (no AI call) based on `language`.
 * Scientific names are never translated.
 */
export function buildOrchidKnowledgeContext(
  data: OrchidKnowledge,
  language: 'ru' | 'en' = 'en'
): string {
  const L = language === 'ru' ? RU_LABELS : EN_LABELS;
  const tr = (value: string | null | undefined): string | '' => {
    if (!value) return '';
    if (language !== 'ru') return value;
    return RU_KB_MAP[value] ?? value; // fall back to original when no translation exists
  };

  const lines: string[] = [];
  lines.push(`${L.title}:`);
  lines.push(`${L.species}:`);
  if (data.species?.scientific_name) lines.push(`  ${data.species.scientific_name}`);
  const desc = tr(data.species?.description);
  if (desc) lines.push(`  ${L.description}: ${desc}`);
  const habitat = tr(data.species?.habitat);
  if (habitat) lines.push(`  ${L.habitat}: ${habitat}`);
  const distribution = tr(data.species?.distribution);
  if (distribution) lines.push(`  ${L.distribution}: ${distribution}`);

  const care = data.care;
  if (care && (care.light || care.watering || care.humidity || care.temperature || care.substrate || care.fertilizer || care.repotting || care.flowering)) {
    lines.push(`${L.care}:`);
    if (care.light) lines.push(`  ${L.light}: ${tr(care.light)}`);
    if (care.watering) lines.push(`  ${L.watering}: ${tr(care.watering)}`);
    if (care.humidity) lines.push(`  ${L.humidity}: ${tr(care.humidity)}`);
    if (care.temperature) lines.push(`  ${L.temperature}: ${tr(care.temperature)}`);
    if (care.substrate) lines.push(`  ${L.substrate}: ${tr(care.substrate)}`);
    if (care.fertilizer) lines.push(`  ${L.fertilizer}: ${tr(care.fertilizer)}`);
    if (care.repotting) lines.push(`  ${L.repotting}: ${tr(care.repotting)}`);
    if (care.flowering) lines.push(`  ${L.flowering}: ${tr(care.flowering)}`);
  }

  if (data.problems && data.problems.length > 0) {
    lines.push(`${L.problems}:`);
    for (const p of data.problems) {
      lines.push(`  - ${tr(p.problem_name)}${p.severity ? ` (${tr(p.severity)})` : ''}`);
      const symptoms = tr(p.symptoms);
      if (symptoms) lines.push(`    ${L.symptoms}: ${symptoms}`);
      const causes = tr(p.possible_causes);
      if (causes) lines.push(`    ${L.causes}: ${causes}`);
      const treatment = tr(p.treatment);
      if (treatment) lines.push(`    ${L.treatment}: ${treatment}`);
    }
  }

  if (data.relatedSpecies && data.relatedSpecies.length > 0) {
    lines.push(`${L.related}:`);
    for (const rel of data.relatedSpecies) {
      lines.push(`  - ${rel.scientific_name}`);
    }
  }

  return lines.join('\n');
}

// English labels (canonical).
const EN_LABELS = {
  title: 'ORCHIA KNOWLEDGE',
  species: 'Species',
  description: 'Description',
  habitat: 'Habitat',
  distribution: 'Distribution',
  care: 'Care',
  light: 'Light',
  watering: 'Watering',
  humidity: 'Humidity',
  temperature: 'Temperature',
  substrate: 'Substrate',
  fertilizer: 'Fertilizer',
  repotting: 'Repotting',
  flowering: 'Flowering',
  problems: 'Problems',
  symptoms: 'Symptoms',
  causes: 'Causes',
  treatment: 'Treatment',
  related: 'Varieties in this genus (reference)',
};

// Russian labels (localized, deterministic).
const RU_LABELS: typeof EN_LABELS = {
  title: 'БАЗА ЗНАНИЙ ОРХИЛАЙФ',
  species: 'Вид',
  description: 'Описание',
  habitat: 'Среда обитания',
  distribution: 'Распространение',
  care: 'Уход',
  light: 'Освещение',
  watering: 'Полив',
  humidity: 'Влажность',
  temperature: 'Температура',
  substrate: 'Субстрат',
  fertilizer: 'Удобрение',
  repotting: 'Пересадка',
  flowering: 'Цветение',
  problems: 'Проблемы',
  symptoms: 'Симптомы',
  causes: 'Возможные причины',
  treatment: 'Лечение',
  related: 'Другие виды этого рода (справочно)',
};

/**
 * Deterministic Russian translation map for Knowledge Base CONTENT.
 * Keyed on the canonical English source strings from the seed migration.
 * Only fields present in the seed are translated; unknown strings fall back
 * to the original English value (never invented text). Scientific names are
 * deliberately NOT present here (never translated).
 */
const RU_KB_MAP: Record<string, string> = {
  // ---- 1) Phalaenopsis amabilis ------------------------------------------------
  'The classic "Moon Orchid" — long arching inflorescences with large, pure-white flowers and a yellow or red lip. A widely grown epiphyte and parent of countless white hybrids.': 'Классическая «Лунная орхидея» — длинные изогнутые цветоносы с крупными чисто-белыми цветками и жёлтой или красной губой. Широко выращиваемый эпифит, родитель бесчисленных белых гибридов.',
  'Lowland tropical rainforests; epiphytic on tree trunks and branches in warm, humid, shaded environments.': 'Низменные тропические леса; эпифит на стволах и ветвях деревьев в тёплой, влажной, затенённой среде.',
  'Java to New Guinea, Indonesia, Philippines, and North-east Queensland (Australia).': 'От Явы до Новой Гвинеи, Индонезия, Филиппины и северо-восток Квинсленда (Австралия).',
  'Bright indirect light; avoid direct midday sun.': 'Яркий рассеянный свет; избегайте прямых полуденных солнечных лучей.',
  'Water when the potting medium approaches dryness and roots turn silvery; about once every 5-7 days.': 'Поливайте, когда субстрат почти высохнет, а корни станут серебристыми; примерно раз в 5–7 дней.',
  'High, 60-80%; add humidifier or humidity tray in dry rooms.': 'Высокая, 60–80%; в сухих помещениях используйте увлажнитель или поддон с водой.',
  'Warm: 22-30°C day, 18-24°C night; avoid cold drafts.': 'Тепло: 22–30 °C днём, 18–24 °C ночью; избегайте холодных сквозняков.',
  'Fine-grade bark or sphagnum-based orchid mix with good drainage.': 'Мелкая кора или субстрат для орхидей на основе сфагнума с хорошим дренажем.',
  'Balanced orchid fertilizer 20-20-20 at half strength every 2 weeks during growth.': 'Сбалансированное удобрение для орхидей 20-20-20 в половинной дозе каждые 2 недели в период роста.',
  'Every 1-2 years after flowering, or when the medium decomposes.': 'Каждые 1–2 года после цветения или когда субстрат разлагается.',
  'Usually once a year; spikes form after a slight night-time temperature drop (≈5°C difference).': 'Обычно раз в год; цветоносы образуются после небольшого ночного понижения температуры (перепад ≈5 °C).',
  'Root rot': 'Корневая гниль',
  'Brown/black mushy roots, wilting leaves despite watering, medium stays soggy.': 'Бурые/чёрные размягчённые корни, увядающие листья несмотря на полив, субстрат постоянно мокрый.',
  'Overwatering, poor drainage, stale decomposed bark.': 'Перелив, плохой дренаж, старая разложившаяся кора.',
  'Cut away rotted roots, allow to dry, repot into fresh bark, reduce watering.': 'Срежьте гнилые корни, дайте подсохнуть, пересадите в свежую кору, сократите полив.',
  'Crown rot': 'Гниль точки роста',
  'Soft, yellowing center leaves; rotting at the crown (area where leaves meet).': 'Мягкие желтеющие центральные листья; гниение в точке роста (место соединения листьев).',
  'Water trapped in the crown/leaf axils, low airflow, cool wet nights.': 'Вода, задержавшаяся в точке роста/пазухах листьев, слабая вентиляция, прохладные влажные ночи.',
  'Keep the crown dry, dab with fungicide, improve airflow, reduce humidity at leaf junction.': 'Держите точку роста сухой, обработайте фунгицидом, улучшите вентиляцию, снизьте влажность у основания листьев.',
  'Bud blast': 'Опадение бутонов',
  'Flower buds turn yellow/brown and drop before opening.': 'Цветочные бутоны желтеют/буреют и опадают до раскрытия.',
  'Sudden temperature or humidity changes, drafts, underwatering during bud development, ethylene.': 'Резкие перепады температуры или влажности, сквозняки, недостаточный полив при формировании бутонов, этилен.',
  'Stabilize environment, avoid drafts, keep even moisture, keep away from ripening fruit.': 'Стабилизируйте условия, избегайте сквозняков, поддерживайте равномерную влажность, держите подальше от созревающих фруктов.',

  // ---- Severity levels ----------------------------------------------------------
  'high': 'высокая',
  'medium': 'средняя',
  'low': 'низкая',

  // ---- 2) Phalaenopsis aphrodite ------------------------------------------------
  'A graceful moth orchid with white, rounded petals and a contrasting yellow or purple-tinged lip; native to the tropical Philippines and Taiwan. Popular in hybrid breeding and as a houseplant.': 'Изящный фаленопсис с белыми округлыми лепестками и контрастной жёлтой или с фиолетовым оттенком губой; родом из тропических Филиппин и Тайваня. Популярен в гибридизации и как комнатное растение.',
  'Tropical and subtropical forests; epiphytic on shaded trunks and branches in warm, humid air.': 'Тропические и субтропические леса; эпифит на затенённых стволах и ветвях в тёплом влажном воздухе.',
  'Philippines, Taiwan, and islands of the West Pacific.': 'Филиппины, Тайвань и острова западной части Тихого океана.',
  'Bright, filtered indirect light; protect from hot midday sun.': 'Яркий рассеянный свет; защищайте от жаркого полуденного солнца.',
  'Water when the medium dries and roots turn silvery, roughly every 5-8 days.': 'Поливайте, когда субстрат подсыхает, а корни становятся серебристыми, примерно каждые 5–8 дней.',
  'High, 60-75%; tolerate normal room humidity with a humidity tray.': 'Высокая, 60–75%; переносит обычную комнатную влажность при использовании поддона с водой.',
  'Warm-temperate: 20-30°C day, 16-22°C night during growth.': 'Тепло-умеренная: 20–30 °C днём, 16–22 °C ночью в период роста.',
  'Coarse bark or bark-perlite mix with excellent drainage.': 'Крупная кора или смесь коры с перлитом с отличным дренажем.',
  'Dilute balanced orchid feed (20-20-20) every 2 weeks in active growth.': 'Разбавленное сбалансированное удобрение для орхидей (20-20-20) каждые 2 недели в период активного роста.',
  'Every 1-2 years after bloom or when bark decomposes.': 'Каждые 1–2 года после цветения или когда кора разлагается.',
  'Spikes after a cool night drop; flowers persist for 2-3 months.': 'Цветоносы появляются после прохладного ночного перепада; цветы держатся 2–3 месяца.',
  'Leaf tip necrosis': 'Некроз кончиков листьев',
  'Brown/black tips on mature leaves that slowly spread inward.': 'Бурые/чёрные кончики на взрослых листьях, постепенно распространяющиеся внутрь.',
  'Salt build-up from over-fertilizing, low humidity, or stressed roots.': 'Накопление солей из-за чрезмерных подкормок, низкая влажность или повреждённые корни.',
  'Flush the pot with clean water, reduce fertilizer, raise humidity.': 'Промойте субстрат чистой водой, сократите подкормки, повысьте влажность.',
  'Spider mites': 'Паутинный клещ',
  'Fine webbing, stippled/pale leaf surfaces, tiny moving dots.': 'Тонкая паутина, точечно-бледная поверхность листьев, крошечные движущиеся точки.',
  'Dry, warm air and low humidity favour mite outbreaks.': 'Сухой тёплый воздух и низкая влажность способствуют вспышкам клеща.',
  'Raise humidity, wipe leaves, apply insecticidal soap or neem oil.': 'Повысьте влажность, протирайте листья, применяйте инсектицидное мыло или масло нима.',
  'Soft yellowing center leaves and mushiness at the crown.': 'Мягкие желтеющие центральные листья и размягчение в точке роста.',
  'Water pooled in the crown, low ventilation, cool nights.': 'Вода, скопившаяся в точке роста, слабая вентиляция, прохладные ночи.',
  'Keep crown dry, apply fungicide, improve airflow after watering.': 'Держите точку роста сухой, обработайте фунгицидом, улучшите вентиляцию после полива.',

  // ---- 3) Dendrobium nobile ------------------------------------------------------
  'A deciduous-type dendrobium with upright pseudobulbs and fragrant white-to-pink flowers with a dark purple lip. Blooms along the nodes of mature canes; classic window-sill orchid.': 'Дендробиум листопадного типа с прямостоячими псевдобульбами и ароматными бело-розовыми цветками с тёмно-пурпурной губой. Цветёт по узлам зрелых побегов; классическая орхидея для подоконника.',
  'Cool-to-warm broadleaf forests, often on mossy rocks and tree branches at moderate altitude.': 'Прохладные и тёплые широколиственные леса, часто на мшистых камнях и ветвях деревьев на умеренной высоте.',
  'Himalaya foothills (Nepal, Bhutan), Northeast India, Myanmar, Thailand, and southern China.': 'Предгорья Гималаев (Непал, Бутан), северо-восток Индии, Мьянма, Таиланд и южный Китай.',
  'Bright but diffuse light; some direct morning sun is welcome.': 'Яркий, но рассеянный свет; немного прямого утреннего солнца полезно.',
  'Water frequently during active growth; reduce drastically in winter rest — allow canes to stay fairly dry.': 'Поливайте часто в период активного роста; резко сократите полив в период зимнего покоя — побеги должны оставаться довольно сухими.',
  'Moderate to high, 50-70%; good airflow is important.': 'Умеренная или высокая, 50–70%; важна хорошая вентиляция.',
  'Grow 20-28°C; give a cool, dry winter rest (10-15°C) to trigger flowering.': 'Содержите при 20–28 °C; для стимуляции цветения нужен прохладный сухой зимний покой (10–15 °C).',
  'Fine bark or bark-perlite; can grow on slabs with moss.': 'Мелкая кора или кора с перлитом; можно выращивать на блоках со мхом.',
  'High-nitrogen feed during spring growth; switch to high-phosphorus at autumn hardening.': 'Удобрение с высоким содержанием азота в период весеннего роста; переходите на фосфорное при осеннем вызревании.',
  'Every 2-3 years or when medium breaks down; repot in spring.': 'Каждые 2–3 года или когда субстрат разлагается; пересаживайте весной.',
  'Flowers from nodes of mature, previous-year canes after a cool dry rest.': 'Цветёт из узлов зрелых прошлогодних побегов после прохладного сухого периода покоя.',
  'Wrinkled pseudobulbs': 'Сморщенные псевдобульбы',
  'Shriveled, accordion-like canes with weak new growth.': 'Сморщенные, «гармошкой» побеги со слабым молодым приростом.',
  'Insufficient water during growth or root damage.': 'Недостаточный полив в период роста или повреждение корней.',
  'Water more regularly during growth season, check roots, repot if medium is stale.': 'Поливайте регулярнее в сезон роста, проверьте корни, пересадите, если субстрат старый.',
  'Mealybugs': 'Мучнистый червец',
  'White cottony clusters in leaf axils and under canes, sticky honeydew.': 'Белые ватообразные скопления в пазухах листьев и под побегами, липкая падь.',
  'Hitchhiked on new plants, warm sheltered spots, low air movement.': 'Занесён с новыми растениями, тёплые укромные места, слабое движение воздуха.',
  'Remove with alcohol swabs, apply insecticidal soap, isolate plant.': 'Удалите ватными тампонами со спиртом, обработайте инсектицидным мылом, изолируйте растение.',
  'Failure to bloom': 'Отсутствие цветения',
  'Healthy growth but no flower buds at nodes.': 'Здоровый рост, но нет цветочных бутонов в узлах.',
  'No cool/dry winter rest, excess nitrogen, inadequate light.': 'Нет прохладного/сухого зимнего покоя, избыток азота, недостаточное освещение.',
  'Provide cooler drier rest in winter, increase light, reduce nitrogen, wait for autumn.': 'Обеспечьте более прохладный и сухой покой зимой, увеличьте освещение, снизьте азот, дождитесь осени.',

  // ---- 4) Cattleya labiata --------------------------------------------------------
  'The autumn-blooming "queen of orchids", with large fragrant lavender-to-mauve flowers and a rich magenta lip with a yellow throat. Bold pseudobulbs carrying one or two leathery leaves.': 'Цветущая осенью «королева орхидей» с крупными ароматными цветками от лавандового до сиреневого цвета и насыщенно-малиновой губой с жёлтым зевом. Крепкие псевдобульбы с одним-двумя кожистыми листьями.',
  'Seasonally dry tropical forests and exposed rocky slopes in northeastern Brazil.': 'Сезонно-сухие тропические леса и открытые каменистые склоны на северо-востоке Бразилии.',
  'Northeast Brazil (Ceará, Pernambuco, Alagoas); widely naturalized in cultivation.': 'Северо-восток Бразилии (Сеара, Пернамбуку, Алагоас); широко натурализована в культуре.',
  'Bright light with some direct sun; Cattleyas need high light to bloom well.': 'Яркий свет с небольшим количеством прямого солнца; каттлеям для хорошего цветения нужно много света.',
  'Water thoroughly when the medium approaches dryness; allow a distinct dry-out between waterings, less in winter.': 'Обильно поливайте, когда субстрат почти высохнет; между поливами давайте субстрату заметно подсохнуть, зимой реже.',
  'Moderate to high, 50-70%; ensure good air movement over the leaves.': 'Умеренная или высокая, 50–70%; обеспечьте хорошее движение воздуха вокруг листьев.',
  'Warm-intermediate: 22-30°C day; prefer a 5-8°C cooler night.': 'Тепло-умеренная: 22–30 °C днём; ночью желательно на 5–8 °C прохладнее.',
  'Coarse bark or large bark-perlite mix with excellent drainage.': 'Крупная кора или крупная смесь коры с перлитом с отличным дренажем.',
  'Balanced feed at half to quarter strength weekly during active growth; reduce in rest.': 'Сбалансированная подкормка в дозе от 1/4 до 1/2 еженедельно в период активного роста; в покое сократить.',
  'Every 2-3 years when the plant overgrows its pot; repot after flowering.': 'Каждые 2–3 года, когда растение перерастает горшок; пересаживайте после цветения.',
  'One or two flowering periods a year; buds form on leading new growths.': 'Один-два периода цветения в год; бутоны закладываются на молодых приростах.',
  'Black rot': 'Чёрная гниль',
  'Soft black water-soaked lesions spreading fast on leaves and pseudobulbs.': 'Мягкие чёрные мокнущие пятна, быстро распространяющиеся по листьям и псевдобульбам.',
  'Damp cool conditions, poor airflow, prolonged leaf wetness.': 'Сырые прохладные условия, слабая вентиляция, длительное намокание листьев.',
  'Cut out infected tissue, apply fungicide, improve ventilation, reduce leaf wetting.': 'Вырежьте поражённые ткани, обработайте фунгицидом, улучшите вентиляцию, не допускайте намокания листьев.',
  'Cattleya scale': 'Щитовка на каттлее',
  'Brown/white armored scale insects on leaves and sheaths, yellowing foliage.': 'Коричневые/белые щитовки на листьях и обёртках, желтеющая листва.',
  'Dirty environment, low airflow, brought in on new plants.': 'Загрязнённая среда, слабая вентиляция, занесена с новыми растениями.',
  'Scrape off scales, treat with horticultural oil, isolate, improve hygiene.': 'Соскоблите щитовок, обработайте садовым маслом, изолируйте, улучшите гигиену.',
  'Sheath / bud failure': 'Засыхание обёртки/бутонов',
  'Sheath turns brown and buds abort or fail to open.': 'Обёртка буреет, бутоны засыхают или не раскрываются.',
  'Water on buds, temperature swings, root stress, insufficient light.': 'Вода на бутонах, перепады температуры, стресс корней, недостаток света.',
  'Keep buds dry, stabilize temperature, check roots, boost light gradually.': 'Держите бутоны сухими, стабилизируйте температуру, проверьте корни, постепенно увеличьте свет.',

  // ---- 5) Vanda coerulea ----------------------------------------------------------
  'The Blue Vanda — striking azure-blue to violet tessellated flowers on tall monopodial stems. Grows best bare-root in baskets with long, airy aerial roots.': 'Голубая ванда — эффектные небесно-голубые и фиолетовые цветки с сетчатым рисунком на высоких моноподиальных стеблях. Лучше всего растёт с открытыми корнями в корзинах с длинными воздушными корнями.',
  'Cool, open, semi-deciduous forests on exposed limestone outcrops at higher elevations.': 'Прохладные открытые полулистопадные леса на открытых известняковых выходах на больших высотах.',
  'Northeast India (Khasi and Jaintia Hills) and adjacent Myanmar.': 'Северо-восток Индии (холмы Кхаси и Джайнтия) и прилегающая Мьянма.',
  'Very bright light, up to strong morning sun; needs high light to flower.': 'Очень яркий свет, вплоть до интенсивного утреннего солнца; для цветения нужно много света.',
  'Water daily in warm weather — Vanda roots demand constant air around them; never let the root mass dry fully for long.': 'Поливайте ежедневно в тёплую погоду — корни ванды требуют постоянного доступа воздуха; не допускайте длительного полного пересыхания корневой массы.',
  'High, 70-85%; provide frequent misting, especially in dry warm air.': 'Высокая, 70–85%; часто опрыскивайте, особенно в сухом тёплом воздухе.',
  'Intermediate-coole: 20-27°C day, 14-20°C night; tolerates cooler air than most Vandas.': 'Умеренно-прохладная: 20–27 °C днём, 14–20 °C ночью; переносит более прохладный воздух, чем большинство ванд.',
  'None — grow bare-root in a basket or mount; no pot medium.': 'Не нужен — выращивайте с открытыми корнями в корзине или на блоке; субстрат в горшке не используется.',
  'Feed weekly during growth with a balanced or high-phosphorus formula misted to the roots.': 'Подкармливайте еженедельно в период роста сбалансированным или фосфорным удобрением, опрыскивая корни.',
  'Repot rarely; only enlarge the basket or refresh mounts when overgrown.': 'Пересаживайте редко; только увеличивайте корзину или обновляйте блок при разрастании.',
  'Blooms from leaf axils opposite to the newest leaves, usually once or twice a year.': 'Цветёт из пазух листьев напротив самых молодых листьев, обычно один-два раза в год.',
  'Sunburn': 'Солнечный ожог',
  'Pale, yellow, or bleached patches on leaves exposed to intense light.': 'Бледные, жёлтые или выгоревшие пятна на листьях, подвергавшихся интенсивному освещению.',
  'Too much direct midday sun without acclimatization.': 'Слишком много прямого полуденного солнца без предварительной адаптации.',
  'Move to filtered light, rebuild exposure gradually, increase humidity.': 'Переставьте в рассеянный свет, увеличивайте освещение постепенно, повысьте влажность.',
  'Root collapse': 'Гибель корней',
  'Dry, brittle, or mushy roots; leaves wilt and shrivel.': 'Сухие, ломкие или размягчённые корни; листья вянут и сморщиваются.',
  'Inconsistent watering, root rot from poor air, or salt build-up.': 'Нерегулярный полив, корневая гниль из-за плохой вентиляции или накопление солей.',
  'Adjust watering to daily in heat, improve air flow, flush salts, repot into a clean basket.': 'В жару поливайте ежедневно, улучшите вентиляцию, промойте соли, пересадите в чистую корзину.',
  'Bacterial leaf spot': 'Бактериальная пятнистость листьев',
  'Water-soaked brown spots with yellow halos that enlarge and coalesce.': 'Мокнущие бурые пятна с жёлтым ореолом, которые увеличиваются и сливаются.',
  'Splashing water, high humidity with poor airflow, wounds.': 'Разбрызгивание воды, высокая влажность при плохой вентиляции, повреждения.',
  'Remove affected leaves, improve circulation, avoid wetting foliage, apply copper fungicide.': 'Удалите поражённые листья, улучшите циркуляцию воздуха, не мочите листву, примените медьсодержащий фунгицид.',

  // ---- 6) Paphiopedilum insigne -----------------------------------------------------
  'The Lady\'s Slipper orchid — a hardy, often terrestrial slipper orchid with glossy green strappy leaves and a single waxy flower, greenish with white dorsal sepal and a prominent pouch (lip).': 'Башмачок — выносливая, часто наземная орхидея с глянцевыми зелёными ремневидными листьями и одиночным восковым цветком, зеленоватым, с белым верхним чашелистиком и выраженной губой-башмачком.',
  'Humid, shaded montane forests, often growing in leaf litter on limestone cliffs.': 'Влажные затенённые горные леса, часто растёт в листовом опаде на известняковых утёсах.',
  'Northeast India and the eastern Himalayas; one of the hardiest paphiopedilums in cultivation.': 'Северо-восток Индии и восточные Гималаи; один из самых выносливых пафиопедилумов в культуре.',
  'Low to medium, shaded light; never direct sun — leaves burn easily.': 'Слабое или среднее затенённое освещение; никогда не ставьте под прямые солнечные лучи — листья легко обгорают.',
  'Keep the medium evenly moist but not soggy; water 1-2 times a week, reduce in winter.': 'Держите субстрат равномерно влажным, но не мокрым; поливайте 1–2 раза в неделю, зимой реже.',
  'High, 60-80%; place over a humidity tray.': 'Высокая, 60–80%; поставьте на поддон с водой.',
  'Intermediate-cool: 16-24°C; dislikes heat above 27°C for long.': 'Умеренно-прохладная: 16–24 °C; не любит длительную жару выше 27 °C.',
  'Fine bark, perlite, and sphagnum mix; often grown nearly terrestrial.': 'Смесь мелкой коры, перлита и сфагнума; часто выращивается почти как наземное растение.',
  'Weak balanced feed every 2-3 weeks during growth; minimal in cool rest.': 'Слабое сбалансированное удобрение каждые 2–3 недели в период роста; минимум в прохладный покой.',
  'Every 1-2 years in spring when the mix decomposes.': 'Каждые 1–2 года весной, когда субстрат разлагается.',
  'Flowers in autumn to winter; new growths produce one bloom at a time.': 'Цветёт с осени до зимы; каждый новый прирост даёт по одному цветку.',
  'Crown / leaf notching': 'Деформация/выемки на листьях',
  'New leaves come out malformed, notched, or stunted with dead tissue at the base.': 'Новые листья вырастают деформированными, с выемками или задержкой роста и мёртвой тканью у основания.',
  'Calcium deficiency or low humidity during new-leaf formation.': 'Недостаток кальция или низкая влажность при формировании новых листьев.',
  'Add calcium, keep humidity high, avoid cold drafts during growth.': 'Внесите кальций, поддерживайте высокую влажность, избегайте холодных сквозняков в период роста.',
  'Root rot (soggy medium)': 'Корневая гниль (переувлажнённый субстрат)',
  'Yellowing base, wilting but wet medium, brown mushy roots.': 'Желтеющее основание, увядание при влажном субстрате, бурые размягчённые корни.',
  'Overwatering, dense degraded medium, poor drainage.': 'Перелив, плотный разложившийся субстрат, плохой дренаж.',
  'Reduce watering, repot in fresh airy mix, trim rotted roots.': 'Сократите полив, пересадите в свежий воздухопроницаемый субстрат, обрежьте гнилые корни.',
  'Aphid infestation': 'Нашествие тли',
  'Clusters of soft green/black insects on buds and new growth, sticky honeydew.': 'Скопления мягких зелёных/чёрных насекомых на бутонах и молодых приростах, липкая падь.',
  'Warm greenhouse, abundant new growth, low predator numbers.': 'Тёплая теплица, обилие молодых приростов, мало естественных врагов.',
  'Wash off, apply insecticidal soap, attract/import ladybirds.': 'Смойте водой, обработайте инсектицидным мылом, привлеките/подселите божьих коровок.',

  // ---- 7) Oncidium flexuosum ---------------------------------------------------------
  'A yellow dancing-lady orchid — tall branching inflorescences bearing many small yellow flowers with brown marks and a large fringed lip. Easy, heat-tolerant, floriferous.': 'Жёлтая «танцующая дама» — высокие ветвистые соцветия со множеством мелких жёлтых цветков с бурыми отметинами и крупной бахромчатой губой. Неприхотлива, жаростойка, обильно цветёт.',
  'Warm, open lowlands and seasonal forests, epiphytic in bright airy positions.': 'Тёплые открытые низменности и сезонные леса, эпифит на ярких хорошо проветриваемых местах.',
  'Brazil (coastal and eastern regions) and Paraguay.': 'Бразилия (прибрежные и восточные районы) и Парагвай.',
  'Bright, filtered light; some morning sun; shade from strong midday heat.': 'Яркий рассеянный свет; немного утреннего солнца; притеняйте от сильной полуденной жары.',
  'Water when the medium is almost dry; allow a good dry-out, less in winter rest.': 'Поливайте, когда субстрат почти полностью высохнет; давайте хорошо просохнуть, в период зимнего покоя реже.',
  'Moderate, 50-70%; tolerates normal household humidity.': 'Умеренная, 50–70%; переносит обычную комнатную влажность.',
  'Warm: 22-30°C day, 16-20°C night; grow warm year-round.': 'Тепло: 22–30 °C днём, 16–20 °C ночью; круглый год содержать в тепле.',
  'Fine-to-medium bark or bark-perlite mix.': 'Мелкая или средняя кора либо смесь коры с перлитом.',
  'Balanced feed every 2 weeks during active growth.': 'Сбалансированная подкормка каждые 2 недели в период активного роста.',
  'Every 1-2 years when crowded or medium breaks down.': 'Каждые 1–2 года при загущении или разложении субстрата.',
  'Spring to summer; new growths mature then produce arching flower spikes.': 'С весны до лета; после вызревания молодые приросты образуют дугообразные цветоносы.',
  'Pseudo-bulb dehydration': 'Обезвоживание псевдобульб',
  'Wrinkled, shrunken pseudobulbs and limp leaves.': 'Сморщенные, смородившиеся псевдобульбы и вялые листья.',
  'Underwatering during growth, weak roots, too hot dry air.': 'Недостаточный полив в период роста, слабые корни, слишком горячий сухой воздух.',
  'Water consistently in growth, check roots, increase humidity.': 'Регулярно поливайте в период роста, проверьте корни, повысьте влажность.',
  'Bud drop on spikes': 'Опадение бутонов на цветоносах',
  'Flower buds yellow, shrivel, and fall before opening.': 'Цветочные бутоны желтеют, сморщиваются и опадают до раскрытия.',
  'Dry air, underwatering, sudden temperature swings during spike development.': 'Сухой воздух, недостаточный полив, резкие перепады температуры в период развития цветоноса.',
  'Stabilize environment, maintain moisture, avoid drafts near spikes.': 'Стабилизируйте условия, поддерживайте влажность, избегайте сквозняков возле цветоносов.',
  'Scale insects': 'Щитовки',
  'Small brown waxy bumps along leaves and pseudobulbs, sticky deposits.': 'Мелкие бурые восковые бугорки вдоль листьев и псевдобульб, липкие выделения.',
  'Low airflow, dense growth, brought in on other plants.': 'Слабая вентиляция, загущённый рост, занесены с другими растениями.',
  'Scrape off, treat with horticultural oil, prune dense growth, improve airflow.': 'Соскоблите, обработайте садовым маслом, проредите загущение, улучшите вентиляцию.',

  // ---- 8) Cymbidium ensifolium ---------------------------------------------------------
  'The Sword-Leaf Cymbidium — an upright, warm-tolerant cymbidium with narrow dark-green leaves and fragrant flowers, often greenish-yellow with red markings and a distinctive lip. Blooms in summer to autumn.': 'Мечелистный цимбидиум — прямостоячий теплолюбивый цимбидиум с узкими тёмно-зелёными листьями и ароматными цветками, часто зеленовато-жёлтыми с красными отметинами и характерной губой. Цветёт летом и осенью.',
  'Open grassy hillsides, woodland edges, and rocky outcrops in warm subtropical regions.': 'Открытые травянистые склоны, опушки лесов и каменистые выходы в тёплых субтропических регионах.',
  'Southern China, Taiwan, Japan (Ryukyus), and Southeast Asia.': 'Южный Китай, Тайвань, Япония (острова Рюкю) и Юго-Восточная Азия.',
  'Bright, filtered light; some morning sun; more light in cooler months.': 'Яркий рассеянный свет; немного утреннего солнца; в прохладные месяцы больше света.',
  'Water regularly during active growth, keep evenly moist; reduce but do not dry fully in winter.': 'Поливайте регулярно в период активного роста, держите субстрат равномерно влажным; зимой сократите полив, но не пересушивайте полностью.',
  'Moderate, 50-70%; good air circulation avoids spotting.': 'Умеренная, 50–70%; хорошая циркуляция воздуха предотвращает пятнистость.',
  'Warm-tolerant: 20-30°C day; can take a cooler rest in winter to harden buds.': 'Теплолюбивый: 20–30 °C днём; зимой может переносить более прохладный покой для вызревания бутонов.',
  'Fine bark, perlite, and sphagnum mix; likes good drainage.': 'Смесь мелкой коры, перлита и сфагнума; любит хороший дренаж.',
  'Balanced feed every 2 weeks in growth; higher phosphorus in late summer.': 'Сбалансированная подкормка каждые 2 недели в период роста; в конце лета больше фосфора.',
  'Every 1-2 years in spring when crowded or medium breaks down.': 'Каждые 1–2 года весной при загущении или разложении субстрата.',
  'Summer to autumn; each mature new growth may carry a short arching raceme.': 'С лета до осени; каждый зрелый прирост может нести короткое дугообразное соцветие.',
  'Anthracnose leaf spot': 'Антракнозная пятнистость листьев',
  'Irregular brown/black sunken spots with yellow margins on leaves.': 'Неровные бурые/чёрные вдавленные пятна с жёлтой каймой на листьях.',
  'High humidity with poor airflow, splashing water, crowded growth.': 'Высокая влажность при плохой вентиляции, разбрызгивание воды, загущенный рост.',
  'Remove infected leaves, improve air movement, avoid wetting foliage, apply fungicide.': 'Удалите поражённые листья, улучшите движение воздуха, не мочите листву, обработайте фунгицидом.',
  'Insufficient flowering': 'Недостаточное цветение',
  'Vigorous leaf growth but few or no flower spikes.': 'Активный рост листьев, но мало или нет цветоносов.',
  'Insufficient light, excess nitrogen, no seasonal rest.': 'Недостаток света, избыток азота, отсутствие сезонного покоя.',
  'Increase light, reduce nitrogen, allow a dryish cool rest, harden growths.': 'Увеличьте свет, снизьте азот, обеспечьте суховатый прохладный покой, дайте приростам вызреть.',
  'Snails and slugs': 'Улитки и слизни',
  'Irregular chewed holes and silvery slime trails on leaves and buds.': 'Неровные объеденные отверстия и серебристые слизистые следы на листьях и бутонах.',
  'Moist shady spots, dense potting, outdoor contact.': 'Влажные затенённые места, плотная посадка, контакт с открытым воздухом.',
  'Remove by hand, set traps/bait, keep area tidy and dry.': 'Удаляйте вручную, ставьте ловушки/приманки, держите место чистым и сухим.',

  // ---- 9) Miltonia spectabilis --------------------------------------------------------
  'Brazilian pansy orchid, prized for its large, flat, boldly coloured flowers with a velvety lip.': 'Бразильская орхидея-анютины глазки, ценится за крупные плоские ярко окрашенные цветки с бархатистой губой.',
  'Epiphytic in seasonally wet, warm coastal forests in south-eastern Brazil, usually on well-drained trees.': 'Эпифит в сезонно влажных тёплых прибрежных лесах юго-восточной Бразилии, обычно на деревьях с хорошим дренажем.',
  'Brazil (Rio de Janeiro and adjacent coastal states).': 'Бразилия (Рио-де-Жанейро и соседние прибрежные штаты).',
  'Bright, filtered light but keep cooler than many orchids; avoid harsh midday sun.': 'Яркий рассеянный свет, но прохладнее, чем для многих орхидей; избегайте жёсткого полуденного солнца.',
  'Water regularly to keep moist in growth, never let the roots stay soggy.': 'Поливайте регулярно, поддерживая влажность в период роста, никогда не допускайте застоя воды у корней.',
  'High, 60-80%; thrives in a humid glasshouse or on a humidity tray.': 'Высокая, 60–80%; отлично чувствует себя во влажной теплице или на поддоне с водой.',
  'Cool-intermediate: about 18-24°C days with a clear cooler night drop; does not like heat.': 'Прохладно-умеренная: примерно 18–24 °C днём с заметным ночным понижением; не любит жару.',
  'Fine bark or sphagnum-heavy mix that stays evenly moist; good drainage.': 'Мелкая кора или субстрат с большим содержанием сфагнума, сохраняющий равномерную влажность; хороший дренаж.',
  'Balanced feed every 2 weeks during active growth; stop as new growths mature.': 'Сбалансированная подкормка каждые 2 недели в период активного роста; прекратите по мере вызревания новых приростов.',
  'Every 2 years in spring, when the medium breaks down.': 'Каждые 2 года весной, когда субстрат разлагается.',
  'Late summer to autumn; flowers last several weeks.': 'С конца лета до осени; цветы держатся несколько недель.',
  'Pseudobulb rot': 'Гниль псевдобульб',
  'Soft, yellowing, collapsing new growths and mushy pseudobulbs.': 'Мягкие желтеющие опадающие молодые приросты и размягчённые псевдобульбы.',
  'Overwatering, poor air circulation, water trapped in leaf sheaths.': 'Перелив, плохая циркуляция воздуха, вода, задержавшаяся в листовых влагалищах.',
  'Cut away rotted tissue, dry the plant, reduce watering, improve airflow.': 'Вырежьте гнилые ткани, просушите растение, сократите полив, улучшите вентиляцию.',
  'Leaf tip browning': 'Побурение кончиков листьев',
  'Dry brown tips on leaves, stunted new growth.': 'Сухие бурые кончики листьев, задержка роста новых приростов.',
  'Low humidity, hard or over-fertilised water, sudden dryness.': 'Низкая влажность, жёсткая вода или избыток удобрений, резкое пересыхание.',
  'Raise humidity, use soft water, flush salts, water before the mix dries out fully.': 'Повысьте влажность, используйте мягкую воду, промойте соли, поливайте до полного пересыхания субстрата.',
  'Red spider mites': 'Красный паутинный клещ',
  'Fine stippling and pale mottling of leaves with fine webbing.': 'Мелкая точечность и бледная пятнистость листьев с тонкой паутиной.',
  'Hot, dry, still air; stressed plants.': 'Горячий сухой застойный воздух; ослабленные растения.',
  'Improve airflow, apply miticide if heavy.': 'Улучшите вентиляцию, при сильном поражении примените акарицид.',

  // ---- 10) Epidendrum radicans ----------------------------------------------------------
  'Reed-stem orchid (ground/Epidendrum) producing clusters of bright orange to red flowers on tall cane-like growths.': 'Орхидея с тростниковидными стеблями (наземная эпидендрум), дающая кисти ярких оранжево-красных цветков на высоких побегах.',
  'Terrestrial on roadsides, rocky slopes and open woodland margins where it gets sun and seasonal rain.': 'Наземное растение на обочинах дорог, каменистых склонах и опушках открытых лесов, где есть солнце и сезонные дожди.',
  'Mexico through Central America to northern South America; naturalised in Florida and the Caribbean.': 'От Мексики через Центральную Америку до северной части Южной Америки; натурализовалась во Флориде и Карибском регионе.',
  'Full sun to bright filtered light; more than most orchids, but protect from the hottest noon.': 'Полное солнце или яркий рассеянный свет; больше, чем большинству орхидей, но защищайте от самого жаркого полудня.',
  'Water well when actively growing; allow the mix to become drier between waterings.': 'Хорошо поливайте в период активного роста; между поливами давайте субстрату подсохнуть.',
  'Moderate, 40-60%; tolerant of ordinary household humidity.': 'Умеренная, 40–60%; выносит обычную комнатную влажность.',
  'Warm: 20-30°C day, tolerates a mild cool night; hardy, forgiving of temperature swings.': 'Тепло: 20–30 °C днём, выносит умеренно прохладные ночи; вынослива, легко переносит перепады температур.',
  'Well-drained mix of bark, perlite and some sphagnum; also grows fine in soil-like media.': 'Хорошо дренированная смесь коры, перлита и небольшого количества сфагнума; также хорошо растёт в почвоподобных субстратах.',
  'High-nitrogen but balanced feed weekly in growth, every 2 weeks when cooler.': 'Еженедельная сбалансированная подкормка с повышенным азотом в период роста, каждые 2 недели в прохладное время.',
  'Divide and pot fresh every 1-2 years as the reed canes multiply.': 'Делите и пересаживайте в свежий субстрат каждые 1–2 года по мере разрастания побегов.',
  'Can flower almost year-round; clusters open from the tips of new growths.': 'Может цвести почти круглый год; кисти раскрываются на концах новых приростов.',
  'Aphids on buds': 'Тля на бутонах',
  'Clusters of small green insects and sticky honeydew on buds and new growth.': 'Скопления мелких зелёных насекомых и липкая падь на бутонах и молодых приростах.',
  'Soft young growth, ants farming aphids, warm still air.': 'Нежные молодые приросты, муравьи, разводящие тлю, тёплый застойный воздух.',
  'Rinse with water, apply insecticidal soap, control ants.': 'Смойте водой, обработайте инсектицидным мылом, боритесь с муравьями.',
  'Leaf yellowing overwater': 'Пожелтение листьев из-за перелива',
  'Yellowing lower leaves and soft mushy roots.': 'Желтеющие нижние листья и мягкие размягчённые корни.',
  'Keeping the mix constantly wet, poor drainage, cool wet roots.': 'Постоянно мокрый субстрат, плохой дренаж, прохладные влажные корни.',
  'Let the mix dry between waterings, repot in a free-draining medium.': 'Давайте субстрату подсыхать между поливами, пересадите в хорошо дренирующий субстрат.',
  'Small brown raised shells on canes and leaf undersides.': 'Мелкие бурые выпуклые щитки на побегах и нижней стороне листьев.',
  'Overcrowding, low airflow, garden-contaminated plants.': 'Загущение, слабая вентиляция, заражённые садовые растения.',
  'Scrub off, apply horticultural oil, quarantine new plants.': 'Счистите, обработайте садовым маслом, изолируйте новые растения.',
};

/**
 * Escape a value for use inside an ilike filter literal. Single quotes inside
 * the search term are doubled so Postgres treats them literally.
 */
function escapeLiteral(value: string): string {
  return value.replace(/'/g, "''");
}
