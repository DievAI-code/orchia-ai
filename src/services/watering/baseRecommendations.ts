import type { BaseWateringRecommendation } from '@/types/watering';

/**
 * Base watering recommendations by orchid genus/species.
 *
 * IMPORTANT: these ranges are NOT strict rules — they are a safe starting point
 * combined with the plant's growing conditions, its real watering history and
 * (when available) an AI recommendation. The scheduler always clamps to a
 * window and lets the user override.
 *
 * Adding a new species is as easy as adding an entry here.
 */
export const BASE_RECOMMENDATIONS: BaseWateringRecommendation[] = [
  { species: 'Phalaenopsis', minIntervalDays: 7, maxIntervalDays: 10, label: 'Phalaenopsis' },
  { species: 'Cattleya', minIntervalDays: 7, maxIntervalDays: 14, label: 'Cattleya' },
  { species: 'Dendrobium', minIntervalDays: 7, maxIntervalDays: 12, label: 'Dendrobium' },
  { species: 'Paphiopedilum', minIntervalDays: 5, maxIntervalDays: 9, label: 'Paphiopedilum' },
  { species: 'Oncidium', minIntervalDays: 5, maxIntervalDays: 9, label: 'Oncidium' },
];

/**
 * Safe generic range used when the species is unknown or not listed above.
 * Conservative to avoid over-watering a plant we do not recognise.
 */
export const DEFAULT_RECOMMENDATION: BaseWateringRecommendation = {
  species: 'unknown',
  minIntervalDays: 7,
  maxIntervalDays: 14,
  label: 'Orchid',
};

/** Normalise a species string (trim, treat commas/hyphens as separators). */
function normalizeSpecies(value: string): string {
  return value.trim().replace(/[,]/g, '');
}

/**
 * Pick the base recommendation for a plant.
 *
 * Species matching is tolerant: it first tries an exact match, then a
 * case-insensitive "starts with" match, then a "contains" match so that e.g.
 * "Phalaenopsis amabilis" resolves to the Phalaenopsis range.
 *
 * Returns `null` for the recommendation metadata when the species is unknown;
 * the caller should show the "Базовая рекомендация" fallback note in that case.
 */
export function getBaseRecommendation(species?: string | null): BaseWateringRecommendation {
  const raw = (species || '').trim().toLowerCase();
  if (!raw) return DEFAULT_RECOMMENDATION;

  // Exact match first.
  const exact = BASE_RECOMMENDATIONS.find((r) => r.species.toLowerCase() === raw);
  if (exact) return exact;

  // Prefix match: "phalaenopsis" (first token of a multi-word species).
  const firstToken = raw.split(/\s+/)[0];
  const byPrefix = BASE_RECOMMENDATIONS.find((r) => r.species.toLowerCase() === firstToken);
  if (byPrefix) return byPrefix;

  // Contains match as a last resort (handles "x Phalaenopsis hybrid", etc.).
  return (
    BASE_RECOMMENDATIONS.find((r) => raw.includes(r.species.toLowerCase())) ??
    DEFAULT_RECOMMENDATION
  );
}

/** True when the species resolved to a known entry (not the generic default). */
export function isKnownSpecies(species?: string | null): boolean {
  return getBaseRecommendation(species) !== DEFAULT_RECOMMENDATION;
}
