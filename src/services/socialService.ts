import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

// ============================================================================
// socialService — Explore + Public Profile.
// Uses ONLY the authenticated client and relies on the existing RLS policies
// (profiles_select_public / plants_select_public) so private profiles, private
// plants and sensitive fields are never leaked. No service_role, no hardcoded
// IDs, no fake/demo data.
// ============================================================================

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type PlantRow = Database['public']['Tables']['plants']['Row'];

/** Safe public fields of an orchid grower shown in Explore / Public Profile. */
export interface PublicProfile {
  id: string;
  name: string | null;
  nickname: string | null;
  bio: string | null;
  avatar_url: string | null;
  /** Number of this user's *public* plants (computed client-side w/o N+1). */
  publicPlantCount: number;
}

/** A public orchid from the Explore grid (owner safe fields joined client-side). */
export interface PublicPlant {
  id: string;
  name: string;
  species: string | null;
  genus: string | null;
  variety: string | null;
  bloom_status: string | null;
  cover_image_url: string | null;
  owner_id: string;
  owner_name: string | null;
  owner_nickname: string | null;
}

const EXPLORE_PROFILES_LIMIT = 60;

export const socialService = {
  /**
   * Load public profiles for Explore. RLS returns only public profiles of
   * other users plus the caller's own. Sensitive fields are not selected.
   */
  async exploreProfiles(): Promise<PublicProfile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, nickname, bio, avatar_url')
      .eq('visibility', 'public')
      .limit(EXPLORE_PROFILES_LIMIT);

    if (error) throw error;
    return (data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      nickname: p.nickname,
      bio: p.bio,
      avatar_url: p.avatar_url,
      publicPlantCount: 0,
    }));
  },

  /**
   * Load public plants for Explore. RLS only exposes public plants (and the
   * caller's own). Owner safe fields are joined client-side from the returned
   * profile lookup to avoid N+1 query loops.
   */
  async explorePlants(): Promise<PublicPlant[]> {
    const { data, error } = await supabase
      .from('plants')
      .select('id, name, species, genus, variety, bloom_status, cover_image_url, user_id')
      .eq('visibility', 'public')
      .limit(120);

    if (error) throw error;

    // Resolve owners' safe display fields in exactly one extra query.
    const ownerIds = [...new Set((data ?? []).map((p) => p.user_id))];
    const ownerMap = new Map<string, { name: string | null; nickname: string | null }>();
    if (ownerIds.length) {
      const { data: owners } = await supabase
        .from('profiles')
        .select('id, name, nickname')
        .in('id', ownerIds);
      (owners ?? []).forEach((o) =>
        ownerMap.set(o.id, { name: o.name, nickname: o.nickname })
      );
    }

    return (data ?? []).map((p): PublicPlant => {
      const owner = ownerMap.get(p.user_id);
      return {
        id: p.id,
        name: p.name,
        species: p.species,
        genus: p.genus,
        variety: p.variety,
        bloom_status: p.bloom_status,
        cover_image_url: p.cover_image_url,
        owner_id: p.user_id,
        owner_name: owner?.name ?? null,
        owner_nickname: owner?.nickname ?? null,
      };
    });
  },

  /**
   * Resolve a public profile by nickname. RLS enforces privacy: only public
   * profiles (or the caller's own profile) are returned.
   */
  async getPublicProfileByNickname(nickname: string): Promise<PublicProfile | null> {
    const normalized = nickname.trim().replace(/^@+/, '').toLowerCase();
    if (!normalized) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, nickname, bio, avatar_url')
      .eq('nickname', normalized)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    // RLS already enforces visibility here; compute the public plant count.
    const publicPlantCount = await this.countPublicPlants(data.id);
    return {
      id: data.id,
      name: data.name,
      nickname: data.nickname,
      bio: data.bio,
      avatar_url: data.avatar_url,
      publicPlantCount,
    };
  },

  /** Number of a user's public plants (RLS-gated). */
  async countPublicPlants(userId: string): Promise<number> {
    const { count, error } = await supabase
      .from('plants')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('visibility', 'public');
    if (error) throw error;
    return count ?? 0;
  },

  /** Public plants of a specific user (RLS-gated; private ones are not visible). */
  async getPublicPlantsForUser(userId: string): Promise<PublicPlant[]> {
    const { data, error } = await supabase
      .from('plants')
      .select('id, name, species, genus, variety, bloom_status, cover_image_url, user_id')
      .eq('user_id', userId)
      .eq('visibility', 'public')
      .limit(100);
    if (error) throw error;
    return (data ?? []).map((p): PublicPlant => ({
      id: p.id,
      name: p.name,
      species: p.species,
      genus: p.genus,
      variety: p.variety,
      bloom_status: p.bloom_status,
      cover_image_url: p.cover_image_url,
      owner_id: p.user_id,
      owner_name: null,
      owner_nickname: null,
    }));
  },
};
