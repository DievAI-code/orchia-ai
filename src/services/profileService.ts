import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];

/**
 * Fields a regular user is allowed to edit on their own profile.
 * Founder/admin fields (plan, ai_limit_override), internal ID and RLS-controlled
 * columns are intentionally excluded. RLS remains the primary access control.
 */
export type ProfileVisibilityLevel = 'public' | 'limited' | 'private';

export type ProfileEditableFields = {
  name: string | null;
  nickname: string | null;
  bio: string | null;
  avatar_url: string | null;
  profile_visibility: ProfileVisibilityLevel;
  welcome_name_mode?: 'name' | 'nickname';
};

export type ProfileUpdateResult = {
  ok: boolean;
  /** The updated profile row when the update succeeded, otherwise null. */
  profile: ProfileRow | null;
  /** Failure code when the update failed, otherwise null. */
  code: 'unauthenticated' | 'missing_profile' | 'nickname_taken' | 'update_failed' | null;
  message: string;
};

/**
 * Service for the current user's own profile. Uses the authenticated Supabase
 * client only — never service_role, never a hardcoded user ID.
 */
export const profileService = {
  /**
   * Fetch the profile of the currently authenticated user.
   */
  async getCurrentProfile(): Promise<ProfileRow | null> {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) return null;
    return data;
  },

  /**
   * Update only the editable fields of the current user's profile.
   */
  async updateCurrentProfile(
    fields: ProfileEditableFields
  ): Promise<ProfileUpdateResult> {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) {
      return { ok: false, profile: null, code: 'unauthenticated', message: 'Not authenticated' };
    }

    // Guard against accidentally writing protected/founder columns.
    const payload: Pick<
      ProfileRow,
      'name' | 'nickname' | 'bio' | 'avatar_url' | 'visibility' | 'profile_visibility'
    > & Partial<Pick<ProfileRow, 'welcome_name_mode'>> = {
      name: fields.name,
      nickname: fields.nickname,
      bio: fields.bio,
      avatar_url: fields.avatar_url,
      profile_visibility: fields.profile_visibility,
      // Keep the legacy field in sync for older clients; RLS uses profile_visibility.
      visibility: fields.profile_visibility === 'private' ? 'private' : 'public',
      ...(fields.welcome_name_mode ? { welcome_name_mode: fields.welcome_name_mode } : {}),
    };

    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select()
      .maybeSingle();

    if (error) {
      // 23505 = unique_violation → nickname already taken
      if (error.code === '23505') {
        return {
          ok: false,
          profile: null,
          code: 'nickname_taken',
          message: error.message,
        };
      }
      return { ok: false, profile: null, code: 'update_failed', message: error.message };
    }

    if (!data) {
      return {
        ok: false,
        profile: null,
        code: 'missing_profile',
        message: 'Profile not found',
      };
    }

    return { ok: true, profile: data, code: null, message: '' };
  },
};
