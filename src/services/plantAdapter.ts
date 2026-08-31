import type { Database } from '@/integrations/supabase/types';
import type { OrchidPlant } from '@/components/OrchidCard';

type PlantRow = Database['public']['Tables']['plants']['Row'];

/**
 * Real Supabase rows (PlantRow) do not carry display-only fields
 * (cover_image, next_care, last_watered) — this adapter fills them in a safe,
 * derived way so that the Plant Collection can render genuine user plants.
 */

/** Map a real health_status string onto the strict union OrchidCard expects. */
function mapHealth(status: string | null): OrchidPlant['health_status'] {
  switch (status) {
    case 'healthy':
    case 'attention':
    case 'critical':
      return status;
    default:
      return (status && status.toLowerCase() as OrchidPlant['health_status']) || 'healthy';
  }
}

/** Map a real bloom_status string onto the strict union OrchidCard expects. */
function mapBloom(status: string | null): OrchidPlant['bloom_status'] {
  switch (status) {
    case 'blooming':
    case 'budding':
    case 'resting':
    case 'unknown':
    case 'not_blooming':
      return status;
    default:
      return (status && status.toLowerCase() as OrchidPlant['bloom_status']) || 'unknown';
  }
}

/**
 * Convert a real Supabase plant row into the UI OrchidPlant shape.
 * cover_image falls back to cover_image_url; next_care/last_watered have
 * safe defaults because the plants table does not track them.
 */
export function toOrchidPlant(row: PlantRow): OrchidPlant {
  const createdAt = row.created_at ? new Date(row.created_at).toLocaleDateString() : '';
  return {
    id: row.id,
    name: row.name || 'Unnamed',
    species: row.species || 'Orchid',
    variety: row.variety || undefined,
    genus: row.genus || undefined,
    health_score: row.health_score ?? 75,
    health_status: mapHealth(row.health_status),
    bloom_status: mapBloom(row.bloom_status),
    cover_image: row.cover_image_url || undefined,
    next_care: '',
    last_watered: createdAt,
    addedAt: createdAt,
    source: 'supabase',
  };
}
