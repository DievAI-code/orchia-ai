import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

// ============================================================================
// founderService — client-side wrapper around the server-side Founder RPCs.
// Every RPC enforces Founder authorization SERVER-SIDE (the client never sends
// founder status or flags). This wrapper only adds typing + error normalization.
// ============================================================================

// Shape returned by the admin_list_users RPC (see migration 20260827124606).
export interface FounderUserRow {
  user_id: string;
  email: string | null;
  created_at: string | null;
  plan: string | null;
  ai_limit_override: number | null;
  current_usage: number;
  effective_limit: number;
  is_premium: boolean;
}

export interface UserListResult {
  rows: FounderUserRow[];
  total: number;
  page: number;
  per_page: number;
}

export interface UserUsageResult {
  user_id: string;
  current_month: string;
  scan_count: number;
  chat_count: number;
  total_used: number;
  limit: number;
  plan: string;
}

type DatabaseWithFunctions = Database;

export const founderService = {
  /** Server-authoritative "am I the founder" check. Route guard + gate. */
  async isFounder(): Promise<boolean> {
    const { data, error } = await supabase
      .rpc('admin_founder_status')
      .single();
    if (error) throw error;
    return data?.is_founder === true;
  },

  /** Paginated, searchable list of users (safe fields only). Founder only. */
  async listUsers(opts: { page?: number; perPage?: number; search?: string } = {}): Promise<UserListResult> {
    const { page = 1, perPage = 20, search = '' } = opts;
    const { data, error } = await supabase
      .rpc('admin_list_users', {
        p_page: page,
        p_per_page: perPage,
        p_search: search,
      });
    if (error) throw error;
    // RPC returns jsonb; normalize to our shape defensively.
    const raw = (data ?? {}) as Record<string, unknown>;
    return {
      rows: ((raw.rows ?? []) as unknown) as FounderUserRow[],
      total: typeof raw.total === 'number' ? raw.total : 0,
      page: typeof raw.page === 'number' ? raw.page : page,
      per_page: typeof raw.per_page === 'number' ? raw.per_page : perPage,
    };
  },

  /** Per-user usage (current + previous month). Founder only. */
  async getUserUsage(userId: string): Promise<UserUsageResult> {
    const { data, error } = await supabase
      .rpc('admin_get_user_usage', { p_user_id: userId })
      .single();
    if (error) throw error;
    return (data ?? {}) as unknown as UserUsageResult;
  },

  /** Set a user's plan (free / pro / master_pro). Founder only. */
  async setUserPlan(userId: string, plan: string): Promise<void> {
    const { error } = await supabase
      .rpc('admin_set_user_plan', { p_user_id: userId, p_plan: plan });
    if (error) throw error;
  },

  /** Set a user's custom AI limit (>= 1). Founder only. */
  async setUserLimit(userId: string, limit: number): Promise<void> {
    const { error } = await supabase
      .rpc('admin_set_user_limit', { p_user_id: userId, p_limit: limit });
    if (error) throw error;
  },
};

export type Database2 = DatabaseWithFunctions;
