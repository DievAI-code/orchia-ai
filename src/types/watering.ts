import type { Database } from '@/integrations/supabase/types';

export type WateringSource = 'ai' | 'user' | 'default' | 'adaptive';

/** Effective "due" status of a plant relative to its next_watering_at. */
export type WateringStatus = 'OVERDUE' | 'TODAY' | 'TOMORROW' | 'UPCOMING';

/** One watering schedule per plant (row shape from Supabase). */
export type WateringScheduleRow = Database['public']['Tables']['watering_schedules']['Row'];
export type WateringScheduleInsert = Database['public']['Tables']['watering_schedules']['Insert'];
export type WateringScheduleUpdate = Database['public']['Tables']['watering_schedules']['Update'];

/** Append-only watering history entries. */
export type WateringLogRow = Database['public']['Tables']['watering_logs']['Row'];
export type WateringLogInsert = Database['public']['Tables']['watering_logs']['Insert'];

/** Base recommendation window for a species (min..max days). */
export interface BaseWateringRecommendation {
  species: string;
  /** Lower bound of the recommended window, in days. */
  minIntervalDays: number;
  /** Upper bound of the recommended window, in days. */
  maxIntervalDays: number;
  /** Localized label shown in the UI (e.g. "Phalaenopsis"). */
  label: string;
}

export interface WateringRecommendationContext {
  /** Species / genus name used to pick a base range. */
  species?: string | null;
  variety?: string | null;
  genus?: string | null;
  notes?: string | null;
  health_status?: string | null;
  health_score?: number | null;
  bloom_status?: string | null;
  /** Growing conditions, only when present (plant model does not always have them). */
  environment?: {
    location?: string;
    light?: string;
    temperature_c?: number;
    humidity_percent?: number;
    substrate?: string;
  };
  /** Last few watering events, most recent last. */
  watering_history?: Array<{ watered_at: string | null }>;
  /** Current user interval, if any. */
  current_interval_days?: number | null;
}

export interface WateringRecommendation {
  /** Recommended days between waterings. */
  recommended_interval_days: number;
  /** Allowed window the scheduler should respect. */
  min_interval_days: number;
  max_interval_days: number;
  /** Model confidence when described by the AI backend. */
  confidence?: 'low' | 'medium' | 'high';
  /** Human-readable explanation (localized by the caller). */
  reason: string;
  /** Source of this recommendation. */
  source: WateringSource;
}

export interface WateringRecommendationResponse {
  data?: WateringRecommendation;
  /** True when we had to fall back to a static base recommendation. */
  usedFallback: boolean;
  error?: string;
}
