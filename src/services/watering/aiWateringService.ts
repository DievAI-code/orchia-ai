import { getBaseRecommendation, isKnownSpecies } from './baseRecommendations';
import type { WateringRecommendation, WateringRecommendationContext, WateringRecommendationResponse } from '@/types/watering';
import { aiRouter } from '@/services/ai/aiRouter';
import type { PlantContext } from '@/services/ai/types';

/**
 * Thin wrapper that produces a WateringRecommendation for a plant.
 *
 * AI is strictly optional: this service NEVER blocks the app on AI. When AI is
 * unavailable (offline, proxy error, quota reached, unauthenticated) it falls
 * back to a safe base recommendation and reports `usedFallback: true`.
 */
export const aiWateringService = {
  /**
   * Build a normalized recommendation for a plant.
   *
   * @param species    plant species (drives the base window).
   * @param context    optional richer context forwarded to the AI.
   * @param options.useAi  when false, skips the AI call (e.g. user disabled AI).
   */
  async recommend(
    species: string | undefined | null,
    context: WateringRecommendationContext = {},
    options: { useAi?: boolean; language?: string } = {}
  ): Promise<WateringRecommendationResponse> {
    const base = getBaseRecommendation(species);
    const known = isKnownSpecies(species);

    const fallback: WateringRecommendation = {
      recommended_interval_days: Math.round((base.minIntervalDays + base.maxIntervalDays) / 2),
      min_interval_days: base.minIntervalDays,
      max_interval_days: base.maxIntervalDays,
      confidence: 'low',
      reason: known
        ? `Base recommendation for ${base.label}`
        : `Base recommendation — unknown species (safe generic window for ${base.label})`,
      source: 'default',
    };

    if (options.useAi === false) {
      return { data: fallback, usedFallback: true };
    }

    // Build the PlantContext accepted by the existing AI provider.
    const plantContext: PlantContext = {
      name: species || context.species || 'Orchid',
      species: species || undefined,
      variety: context.variety || undefined,
      genus: context.genus || undefined,
      health_status: context.health_status || undefined,
      health_score: context.health_score ?? undefined,
      bloom_status: context.bloom_status || undefined,
      notes: context.notes || undefined,
      environment: context.environment,
      watering_history: (context.watering_history || []).map((h) => ({
        date: h.watered_at || '',
      })),
    };

    try {
      const res = await aiRouter.recommendWatering(
        plantContext,
        { minIntervalDays: base.minIntervalDays, maxIntervalDays: base.maxIntervalDays }
      );

      if (!res.data) {
        return { data: fallback, usedFallback: true };
      }

      // Clamp the AI numbers back into the safe base window.
      const d = res.data;
      const min = Math.min(base.minIntervalDays, d.min_interval_days);
      const max = Math.max(base.maxIntervalDays, d.max_interval_days);
      const recommended = Math.min(max, Math.max(min, d.recommended_interval_days));

      return {
        data: {
          recommended_interval_days: recommended,
          min_interval_days: min,
          max_interval_days: max,
          confidence: d.confidence || 'low',
          reason: d.reason || 'AI recommendation',
          source: 'ai',
        },
        usedFallback: false,
      };
    } catch (err) {
      // Never throw: the app must keep working on the base recommendation.
      console.warn('[ORCHIA] AI watering recommendation unavailable, using base:', err);
      return { data: fallback, usedFallback: true, error: err instanceof Error ? err.message : 'AI unavailable' };
    }
  },
};
