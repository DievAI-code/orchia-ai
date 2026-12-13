import { supabase } from '@/integrations/supabase/client';

// ============================================================================
// communityService — real backend for the Community feed.
// Uses ONLY the authenticated client; all access control lives in RLS
// (posts/post_photos/post_likes/post_comments policies, see migration
// 20260914110000_unified_access_control.sql). No service_role, no demo data.
// Photos are stored as bounded data-URL strings (no storage buckets exist).
// Unified access control model:
//   posts.visibility → 'public' | 'followers' | 'private'
// ============================================================================

export interface CommunityAuthor {
  id: string;
  name: string | null;
  nickname: string | null;
  avatar_url: string | null;
}

export interface CommunityPost {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
  is_own: boolean;
  author: CommunityAuthor | null;
  photos: string[];
  like_count: number;
  liked_by_me: boolean;
  comments: CommunityComment[];
  plant: { id: string; name: string } | null;
}

export interface CommunityComment {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  is_own: boolean;
  author: CommunityAuthor | null;
}

const FEED_LIMIT = 20;

type FollowRow = { following_id: string };
type FollowQuery = {
  select: (columns: string) => {
    eq: (column: string, value: string) => PromiseLike<{ data: FollowRow[] | null; error: { message?: string } | null }>;
  };
};

function followsTable(): FollowQuery {
  return supabase.from('follows' as never) as unknown as FollowQuery;
}

type PostRow = {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
  profiles: CommunityAuthor | null;
  post_photos: { image_url: string }[] | null;
  post_likes: { user_id: string }[] | null;
  post_comments:
    | ({
        id: string;
        post_id: string;
        user_id: string;
        body: string;
        created_at: string;
        profiles: CommunityAuthor | null;
      } | null)[]
    | null;
  plants?: { id: string; name: string } | null;
};

function toPost(row: PostRow, meId: string): CommunityPost {
  const likes = row.post_likes ?? [];
  const rawComments = row.post_comments ?? [];
  return {
    id: row.id,
    user_id: row.user_id,
    body: row.body,
    created_at: row.created_at,
    is_own: row.user_id === meId,
    author: row.profiles,
    photos: (row.post_photos ?? []).map((p) => p.image_url),
    like_count: likes.length,
    liked_by_me: likes.some((l) => l.user_id === meId),
    comments: rawComments
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .map((c) => ({
        id: c.id,
        post_id: c.post_id,
        user_id: c.user_id,
        body: c.body,
        created_at: c.created_at,
        is_own: c.user_id === meId,
        author: c.profiles,
      })),
    plant: row.plants ?? null,
  };
}

function getCurrentUserId(): Promise<string | null> {
  return supabase.auth.getUser().then((r) => r.data.user?.id ?? null);
}

export const communityService = {
  /** Load the visible feed (RLS: own posts + public posts of public profiles). */
  async loadFeed(mode: 'forYou' | 'following' = 'forYou', offset = 0, authorId?: string): Promise<CommunityPost[]> {
    const meId = await getCurrentUserId();
    if (!meId) return [];
    const applyFilters = (query: ReturnType<typeof supabase.from>) => {
      const filtered = query.order('created_at', { ascending: false }).range(offset, offset + FEED_LIMIT - 1);
      return authorId ? filtered.eq('user_id', authorId) : filtered;
    };
    const load = (withPlant: boolean) => {
      const select = withPlant
        ? `id, user_id, body, created_at,
           profiles!posts_user_id_fkey(id, name, nickname, avatar_url),
           post_photos(image_url), post_likes(user_id),
           post_comments(id, post_id, user_id, body, created_at, profiles!post_comments_user_id_fkey(id, name, nickname, avatar_url)), plants(id, name)`
        : `id, user_id, body, created_at,
           profiles!posts_user_id_fkey(id, name, nickname, avatar_url),
           post_photos(image_url), post_likes(user_id),
           post_comments(id, post_id, user_id, body, created_at, profiles!post_comments_user_id_fkey(id, name, nickname, avatar_url))`;
      return applyFilters(supabase.from('posts').select(select));
    };
    let query = load(true);
    if (mode === 'following') {
      const { data: follows, error: followError } = await followsTable()
        .select('following_id').eq('follower_id', meId);
      if (followError) throw followError;
      const ids = [meId, ...(follows ?? []).map((f: { following_id: string }) => f.following_id)];
      query = query.in('user_id', ids);
    }
    let { data, error } = await query;
    // P0 adds posts.plant_id. Older production schemas should still have a
    // fully working social feed while that optional migration is pending.
    if (error && /plant|relationship|schema cache|column/i.test(error.message ?? '')) {
      let fallback = load(false);
      if (mode === 'following') {
        const { data: follows } = await followsTable().select('following_id').eq('follower_id', meId);
        const ids = [meId, ...((follows ?? []) as FollowRow[]).map((f) => f.following_id)];
        fallback = fallback.in('user_id', ids);
      }
      ({ data, error } = await fallback);
    }
    if (error) throw error;
    return ((data ?? []) as unknown as PostRow[]).map((r) => toPost(r, meId));
  },

  /** Create a post (optionally with data-URL photos). Returns the new post id. */
  async createPost(body: string, photos: string[], plantId?: string | null): Promise<string> {
    const meId = await getCurrentUserId();
    if (!meId) throw new Error('unauthenticated');
    let { data, error } = await supabase
      .from('posts')
      .insert({ user_id: meId, body, visibility: 'public', plant_id: plantId ?? null } as never)
      .select('id')
      .single();
    // Keep publishing available when the optional plant reference migration
    // has not reached the connected Supabase project yet.
    if (error && /plant_id|schema cache|column/i.test(error.message ?? '')) {
      ({ data, error } = await supabase
        .from('posts')
        .insert({ user_id: meId, body, visibility: 'public' })
        .select('id')
        .single());
    }
    if (error) throw error;
    const postId = data.id as string;
    if (photos.length > 0) {
      const { error: phErr } = await supabase
        .from('post_photos')
        .insert(photos.map((image_url) => ({ post_id: postId, user_id: meId, image_url })));
      if (phErr) throw phErr;
    }
    return postId;
  },

  /** Delete own post (RLS: auth.uid() = user_id). Photos cascade. */
  async deletePost(postId: string): Promise<boolean> {
    const { error } = await supabase.from('posts').delete().eq('id', postId);
    if (error) {
      console.warn('[ORCHIA community] delete post failed:', error.message);
      return false;
    }
    return true;
  },

  /** Toggle the caller's like on a post. Returns the new liked state. */
  async toggleLike(postId: string, currentlyLiked: boolean): Promise<boolean> {
    const meId = await getCurrentUserId();
    if (!meId) throw new Error('unauthenticated');
    if (currentlyLiked) {
      const { error } = await supabase
        .from('post_likes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', meId);
      if (error) throw error;
      return false;
    }
    const { error } = await supabase
      .from('post_likes')
      .insert({ post_id: postId, user_id: meId });
    // Duplicate like (race) is harmless — treat as success.
    if (error && error.code !== '23505') throw error;
    return true;
  },

  /** Add a comment to a visible post. Returns the created comment id. */
  async addComment(postId: string, body: string): Promise<void> {
    const meId = await getCurrentUserId();
    if (!meId) throw new Error('unauthenticated');
    const { error } = await supabase
      .from('post_comments')
      .insert({ post_id: postId, user_id: meId, body });
    if (error) throw error;
  },

  /** Delete own comment (RLS: auth.uid() = user_id). */
  async deleteComment(commentId: string): Promise<boolean> {
    const { error } = await supabase
      .from('post_comments')
      .delete()
      .eq('id', commentId);
    if (error) {
      console.warn('[ORCHIA community] delete comment failed:', error.message);
      return false;
    }
    return true;
  },
};
