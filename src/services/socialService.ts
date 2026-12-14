import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

// ============================================================================
// socialService — Explore + Public Profile.
// Uses ONLY the authenticated client and relies on the existing RLS policies
// so private profiles, private plants and sensitive fields are never leaked.
// No service_role, no hardcoded IDs, no fake/demo data.
// ===========================================================================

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
  followerCount?: number;
  followingCount?: number;
  isFollowing?: boolean;
}

/** Stable profile route: nickname when available, user ID otherwise. */
export function getPublicProfilePath(profile: Pick<PublicProfile, 'id' | 'nickname'>): string {
  return profile.nickname
    ? `/u/${encodeURIComponent(profile.nickname)}`
    : `/u/id/${encodeURIComponent(profile.id)}`;
}

/** Visibility levels introduced by unified access control model. */
export type ProfileVisibilityLevel = 'public' | 'limited' | 'private';

/** Extended profile for internal use including visibility level. */
export interface PublicProfileWithVisibility extends PublicProfile {
  _visibility?: ProfileVisibilityLevel;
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

export interface SocialNotification {
  id: string;
  type: 'follow' | 'like' | 'comment' | 'reply' | 'friend_request' | 'exchange_proposal' | 'exchange_accepted' | 'exchange_declined' | 'exchange_dispatched' | 'exchange_completed' | 'exchange_cancelled' | 'message' | 'exchange_report_update';
  actor_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

const EXPLORE_PROFILES_LIMIT = 60;

type DbError = { code?: string; message?: string };

type ThenableQuery<T> = PromiseLike<{
  data: T | null;
  count: number | null;
  error: DbError | null;
}> & {
  eq: (column: string, value: string) => ThenableQuery<T>;
  is: (column: string, value: null) => ThenableQuery<T>;
  order: (column: string, options: { ascending: boolean }) => ThenableQuery<T>;
  limit: (count: number) => ThenableQuery<T>;
  or: (filters: string) => ThenableQuery<T>;
  maybeSingle: () => PromiseLike<{ data: unknown; error: DbError | null }>;
};

type UntypedTable<TInsert, TRow> = {
  insert: (values: TInsert) => PromiseLike<{ error: DbError | null }>;
  delete: () => ThenableQuery<null>;
  select: (columns: string, options?: { count?: 'exact'; head?: boolean }) => ThenableQuery<TRow[]>;
  update: (values: Partial<TRow>) => ThenableQuery<TRow[]>;
};

type FriendRequestRow = { id: string; requester_id: string; recipient_id: string; status: 'pending' | 'accepted' | 'declined'; created_at?: string; updated_at?: string; };
type FriendRequestInsert = Omit<FriendRequestRow, 'id' | 'created_at' | 'updated_at'>;
function friendRequestsTable() {
  return supabase.from('friend_requests' as never) as unknown as UntypedTable<FriendRequestInsert, FriendRequestRow>;
}
export type FriendState = 'none' | 'sent' | 'received' | 'friends';

type FollowRow = {
  follower_id: string;
  following_id: string;
};

function followsTable() {
  return supabase.from('follows' as never) as unknown as UntypedTable<FollowRow, FollowRow>;
}

function notificationsTable() {
  return supabase.from('notifications' as never) as unknown as UntypedTable<SocialNotification, SocialNotification>;
}

export const socialService = {
  async followUser(followingId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('unauthenticated');
    if (user.id === followingId) throw new Error('self_follow');
    const { error } = await followsTable()
      .insert({ follower_id: user.id, following_id: followingId });
    if (error && error.code !== '23505') throw error;
  },
  async unfollowUser(followingId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('unauthenticated');
    const { error } = await followsTable()
      .delete().eq('follower_id', user.id).eq('following_id', followingId);
    if (error) throw error;
  },
  async getFollowState(followingId: string): Promise<{ isFollowing: boolean; followers: number; following: number }> {
    const { data: { user } } = await supabase.auth.getUser();
    const q = followsTable();
    const [{ count: followers }, { count: following }, state] = await Promise.all([
      q.select('follower_id', { count: 'exact', head: true }).eq('following_id', followingId),
      q.select('following_id', { count: 'exact', head: true }).eq('follower_id', followingId),
      user ? q.select('follower_id').eq('follower_id', user.id).eq('following_id', followingId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    return { isFollowing: Boolean(state?.data), followers: followers ?? 0, following: following ?? 0 };
  },
  async getFriendState(otherUserId: string): Promise<FriendState> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.id === otherUserId) return 'none';
    const table = friendRequestsTable();
    const [outgoing, incoming] = await Promise.all([
      table.select('id,requester_id,recipient_id,status').eq('requester_id', user.id).eq('recipient_id', otherUserId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      table.select('id,requester_id,recipient_id,status').eq('requester_id', otherUserId).eq('recipient_id', user.id).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (outgoing.error) throw outgoing.error;
    if (incoming.error) throw incoming.error;
    const sent = outgoing.data as FriendRequestRow | null, received = incoming.data as FriendRequestRow | null;
    if (sent?.status === 'accepted' || received?.status === 'accepted') return 'friends';
    if (received?.status === 'pending') return 'received';
    if (sent?.status === 'pending') return 'sent';
    return 'none';
  },
  async sendFriendRequest(recipientId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('unauthenticated');
    if (user.id === recipientId) throw new Error('self_friend_request');
    const state = await this.getFriendState(recipientId);
    if (state === 'friends' || state === 'sent') return;
    if (state === 'received') throw new Error('incoming_request_exists');
    const { error } = await friendRequestsTable().insert({ requester_id: user.id, recipient_id: recipientId, status: 'pending' });
    if (error && error.code !== '23505') throw error;
  },
  async respondToFriendRequest(requesterId: string, accept: boolean): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('unauthenticated');
    const { data, error } = await friendRequestsTable().select('id,requester_id,recipient_id,status')
      .eq('requester_id', requesterId).eq('recipient_id', user.id).order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    const request = data as FriendRequestRow | null;
    if (!request || request.status !== 'pending') throw new Error('request_not_pending');
    const { error: updateError } = await friendRequestsTable().update({ status: accept ? 'accepted' : 'declined', updated_at: new Date().toISOString() }).eq('id', request.id);
    if (updateError) throw updateError;
  },
  async cancelFriendRequest(recipientId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('unauthenticated');
    const { error } = await friendRequestsTable().delete().eq('requester_id', user.id).eq('recipient_id', recipientId);
    if (error) throw error;
  },
  async getOwnPlants(): Promise<Array<{ id: string; name: string }>> {
    const { data, error } = await supabase.from('plants').select('id, name').order('name');
    if (error) throw error;
    return data ?? [];
  },
  async listNotifications(): Promise<SocialNotification[]> {
    const { data, error } = await notificationsTable()
      .select('id,type,actor_id,entity_type,entity_id,read_at,created_at')
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data ?? [];
  },
  async unreadNotificationCount(): Promise<number> {
    const { count, error } = await notificationsTable()
      .select('id', { count: 'exact', head: true }).is('read_at', null);
    if (error) throw error;
    return count ?? 0;
  },
  async markNotificationRead(id: string): Promise<void> {
    const { error } = await notificationsTable()
      .update({ read_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async markAllNotificationsRead(): Promise<void> {
    const { error } = await notificationsTable()
      .update({ read_at: new Date().toISOString() }).is('read_at', null);
    if (error) throw error;
  },
  /**
   * Load profiles for Explore. Legacy filter (visibility='public') maintained
   * for backward compatibility. After migration RLS handles privacy via
   * profile_visibility != 'private'.
   */
  async getFriends(): Promise<PublicProfile[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data: requests, error: requestsError } = await friendRequestsTable().select('id,requester_id,recipient_id,status')
      .eq('status', 'accepted').or(`requester_id.eq.${user.id},recipient_id.eq.${user.id}`).limit(500);
    if (requestsError) throw requestsError;
    const friendIds = [...new Set((requests ?? []).map((request) => request.requester_id === user.id ? request.recipient_id : request.requester_id))];
    if (!friendIds.length) return [];
    const { data, error } = await supabase.from('profiles').select('id, name, nickname, bio, avatar_url, profile_visibility')
      .in('id', friendIds).in('profile_visibility', ['public', 'limited']).order('name', { ascending: true });
    if (error) throw error;
    return (data ?? []).map((profile) => ({
      id: profile.id, name: profile.name, nickname: profile.nickname,
      bio: profile.profile_visibility === 'limited' ? null : profile.bio,
      avatar_url: profile.profile_visibility === 'limited' ? null : profile.avatar_url, publicPlantCount: 0,
    }));
  },
  async exploreProfiles(): Promise<PublicProfile[]> {
    type ExploreProfileRow = {
      id: string;
      name: string | null;
      nickname: string | null;
      bio: string | null;
      avatar_url: string | null;
      profile_visibility: ProfileVisibilityLevel;
    };
    const profilesQuery = supabase.from('profiles') as unknown as {
      select: (columns: string) => {
        in: (column: string, values: string[]) => {
          limit: (count: number) => PromiseLike<{
            data: ExploreProfileRow[] | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
    const { data, error } = await profilesQuery
      .select('id, name, nickname, bio, avatar_url, profile_visibility')
      .in('profile_visibility', ['public', 'limited'])
      .limit(EXPLORE_PROFILES_LIMIT);

    if (error) throw error;
    return (data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      nickname: p.nickname,
      bio: p.profile_visibility === 'limited' ? null : p.bio,
      avatar_url: p.profile_visibility === 'limited' ? null : p.avatar_url,
      publicPlantCount: 0,
    }));
  },

  /**
   * Load plants for Explore. RLS-gated: only public plants of non-private profiles.
   */
  async explorePlants(): Promise<PublicPlant[]> {
    const { data, error } = await supabase
      .from('plants')
      .select('id, name, species, genus, variety, bloom_status, cover_image_url, user_id')
      .eq('is_public', true)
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
      .select('id, name, nickname, bio, avatar_url, profile_visibility')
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
      bio: data.profile_visibility === 'limited' ? null : data.bio,
      avatar_url: data.profile_visibility === 'limited' ? null : data.avatar_url,
      publicPlantCount,
    };
  },

  /** Resolve a profile by stable user ID when no public nickname is set. RLS remains authoritative. */
  async getPublicProfileById(userId: string): Promise<PublicProfile | null> {
    const normalized = userId.trim();
    if (!normalized) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, nickname, bio, avatar_url, profile_visibility')
      .eq('id', normalized)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    const publicPlantCount = await this.countPublicPlants(data.id);
    return {
      id: data.id,
      name: data.name,
      nickname: data.nickname,
      bio: data.profile_visibility === 'limited' ? null : data.bio,
      avatar_url: data.profile_visibility === 'limited' ? null : data.avatar_url,
      publicPlantCount,
    };
  },

  /** Number of a user's public plants (explicit filter ensures consistent count across viewers). */
  async countPublicPlants(userId: string): Promise<number> {
    const { count, error } = await supabase
      .from('plants')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_public', true);
    if (error) throw error;
    return count ?? 0;
  },

  /** Public plants of a specific user (RLS-gated; private ones are not visible). */
  async getPublicPlantsForUser(userId: string): Promise<PublicPlant[]> {
    const { data, error } = await supabase
      .from('plants')
      .select('id, name, species, genus, variety, bloom_status, cover_image_url, user_id')
      .eq('user_id', userId)
      .eq('is_public', true)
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
