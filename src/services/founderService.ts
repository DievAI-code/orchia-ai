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

let adminGrant: string | null = null;

async function adminRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('ACCESS_DENIED');
  const url = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/${name}`;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
      ...(adminGrant ? { 'x-admin-grant': adminGrant } : {}),
    },
    body: JSON.stringify(args),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message || 'ACCESS_DENIED');
  return body as T;
}

export const founderService = {
  /** Server-authoritative "am I the founder" check. Route guard + gate. */

  async getRole(): Promise<{ role: 'owner' | 'administrator' | 'moderator' | 'user'; isOwner: boolean }> {
    const { data, error } = await (supabase as any).rpc('admin_role_status');
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    const role = row?.role;
    return {
      role: role === 'owner' || role === 'administrator' || role === 'moderator' ? role : 'user',
      isOwner: row?.is_owner === true,
    };
  },

  async isFounder(): Promise<boolean> {
    const data = await adminRpc<Array<{ is_founder: boolean }>>('admin_founder_status');
    return data?.[0]?.is_founder === true;
  },

  async authenticate(): Promise<void> {
    const { data, error } = await supabase.functions.invoke('admin-auth', {
      body: { action: 'authenticate' },
    });
    if (error || typeof data?.grant !== 'string') throw new Error('INVALID_PASSWORD');
    adminGrant = data.grant;
  },

  async logoutAdmin(): Promise<void> {
    const grant = adminGrant;
    adminGrant = null;
    if (!grant) return;
    await supabase.functions.invoke('admin-auth', {
      body: { action: 'logout' },
      headers: { 'x-admin-grant': grant },
    });
  },

  clearAdminGrant(): void {
    adminGrant = null;
  },

  /** Paginated, searchable list of users (safe fields only). Founder only. */
  async listUsers(opts: { page?: number; perPage?: number; search?: string } = {}): Promise<UserListResult> {
    const { page = 1, perPage = 20, search = '' } = opts;
    const data = await adminRpc<Record<string, unknown>>('admin_list_users', {
        p_page: page,
        p_per_page: perPage,
        p_search: search,
      });
    // RPC returns jsonb; normalize to our shape defensively.
    const raw = data ?? {};
    return {
      rows: ((raw.rows ?? []) as unknown) as FounderUserRow[],
      total: typeof raw.total === 'number' ? raw.total : 0,
      page: typeof raw.page === 'number' ? raw.page : page,
      per_page: typeof raw.per_page === 'number' ? raw.per_page : perPage,
    };
  },

  /** Per-user usage (current + previous month). Founder only. */
  async getUserUsage(userId: string): Promise<UserUsageResult> {
    const data = await adminRpc<UserUsageResult>('admin_get_user_usage', { p_user_id: userId });
    return (data ?? {}) as unknown as UserUsageResult;
  },

  /** Set a user's plan (free / pro / master_pro). Founder only. */
  async setUserPlan(userId: string, plan: string): Promise<void> {
    await adminRpc('admin_set_user_plan', { p_user_id: userId, p_plan: plan });
  },

  /** Set a user's custom AI limit (>= 1). Founder only. */
  async setUserLimit(userId: string, limit: number): Promise<void> {
    await adminRpc('admin_set_user_limit', { p_user_id: userId, p_limit: limit });
  },


  async assignRole(userId: string, role: 'administrator' | 'moderator' | null): Promise<void> {
    const { error } = await (supabase as any).rpc('admin_assign_role', { p_user_id: userId, p_role: role });
    if (error) throw error;
  },
  async listRoleAssignments(): Promise<Array<{ user_id: string; email: string | null; role: string; assigned_at: string }>> {
    const { data, error } = await (supabase as any).rpc('admin_list_role_assignments');
    if (error) throw error;
    return (data ?? []) as Array<{ user_id: string; email: string | null; role: string; assigned_at: string }>;
  },
  async updatePaymentSettings(settings: Record<string, unknown>): Promise<void> { await adminRpc('admin_update_payment_settings', settings); },
  async upsertPaymentPackage(pkg: Record<string, unknown>): Promise<void> { await adminRpc('admin_upsert_payment_package', pkg); },
  async paymentRequests(): Promise<Record<string, unknown>[]> { return (await adminRpc<Record<string, unknown>[]>('admin_list_payment_requests', { p_limit: 200 })) ?? []; },
  async confirmPaymentRequest(id: string): Promise<void> { await adminRpc('admin_confirm_payment_request', { p_request_id: id }); },
  async rejectPaymentRequest(id: string, reason: string): Promise<void> { await adminRpc('admin_reject_payment_request', { p_request_id: id, p_reason: reason }); },
  async adjustCredits(userId: string, delta: number, reason: string): Promise<void> { await adminRpc('admin_adjust_ai_credits', { p_user_id: userId, p_delta: delta, p_reason: reason }); },
  async setEntitlement(userId: string, unlimitedUntil: string | null, blocked: boolean): Promise<void> { await adminRpc('admin_set_ai_entitlement', { p_user_id: userId, p_unlimited_until: unlimitedUntil, p_ai_blocked: blocked }); },
  async setLimitWithAudit(userId: string, limit: number): Promise<void> { await adminRpc('admin_set_ai_limit_with_audit', { p_user_id: userId, p_limit: limit }); },
  async audit(): Promise<Record<string, unknown>[]> { return (await adminRpc<Record<string, unknown>[]>('admin_list_audit', { p_limit: 100 })) ?? []; },
  async syncOrchidReferenceImages(opts: { limit?: number; offset?: number } = {}): Promise<{
    success: boolean; importedImages: number; scannedOccurrences: number;
    totalMatchingOccurrences: number; skippedNoLicense: number; skippedNoCreator: number;
    embeddedImages: number; embeddingSkipped: number; embeddingModel: string;
    nextOffset: number; endOfRecords: boolean;
  }> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('ACCESS_DENIED');
    if (!adminGrant) throw new Error('ADMIN_SESSION_EXPIRED');
    const baseUrl = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const response = await fetch(`${baseUrl}/functions/v1/orchid-knowledge-sync`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
        'x-admin-grant': adminGrant,
      },
      body: JSON.stringify({ limit: opts.limit ?? 50, offset: opts.offset ?? 0 }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.success !== true) {
      throw new Error(body?.detail || body?.error || 'ORCHID_KNOWLEDGE_SYNC_FAILED');
    }
    return body;
  },
};

export type Database2 = DatabaseWithFunctions;
