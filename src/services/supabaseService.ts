import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';

export type PlantRow = Database['public']['Tables']['plants']['Row'];
export type PlantInsert = Database['public']['Tables']['plants']['Insert'];
export type PlantScanRow = Database['public']['Tables']['plant_scans']['Row'];
export type CareTaskRow = Database['public']['Tables']['care_tasks']['Row'];
export type AIMessageRow = Database['public']['Tables']['ai_messages']['Row'];
export type ProfileRow = Database['public']['Tables']['profiles']['Row'];

/**
 * Service to manage Supabase database operations cleanly with user safety checks.
 */
export const supabaseService = {
  /**
   * Get current authenticated user
   */
  async getCurrentUser() {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) return null;
      return user;
    } catch {
      return null;
    }
  },

  /**
   * Fetch all plants for current user
   */
  async getPlants(): Promise<PlantRow[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('plants')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[ORCHIA Supabase] Error fetching plants:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Alias for getPlants — used by the Collection loader on the dashboard.
   */
  async listUserPlants(): Promise<PlantRow[]> {
    return this.getPlants();
  },

  /**
   * Create a new plant
   */
  async createPlant(plant: Omit<PlantInsert, 'user_id'>): Promise<PlantRow | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('plants')
      .insert({
        ...plant,
        user_id: user.id,
      })
      .select()
      .single();

    if (error) {
      console.warn('[ORCHIA Supabase] Error creating plant:', error.message);
      return null;
    }
    return data;
  },

  /**
   * Update an existing plant
   */
  async updatePlant(plantId: string, updates: Partial<PlantRow>): Promise<PlantRow | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('plants')
      .update(updates)
      .eq('id', plantId)
      .select()
      .single();

    if (error) {
      console.warn('[ORCHIA Supabase] Error updating plant:', error.message);
      return null;
    }
    return data;
  },

  /**
   * Delete a plant
   */
  async deletePlant(plantId: string): Promise<boolean> {
    const user = await this.getCurrentUser();
    if (!user) return false;

    const { error } = await supabase
      .from('plants')
      .delete()
      .eq('id', plantId);

    if (error) {
      console.warn('[ORCHIA Supabase] Error deleting plant:', error.message);
      return false;
    }
    return true;
  },

  /**
   * Save an AI diagnostic scan result
   */
  async saveScanResult(scan: {
    plant_id?: string | null;
    image_url?: string | null;
    scan_type: string;
    health_score: number;
    status: string;
    analysis: unknown;
    recommendations: unknown;
    risk_level?: string;
    scan_result?: unknown;
  }): Promise<PlantScanRow | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('plant_scans')
      .insert({
        user_id: user.id,
        plant_id: scan.plant_id || null,
        image_url: scan.image_url || null,
        scan_type: scan.scan_type,
        health_score: scan.health_score,
        status: scan.status,
        analysis: scan.analysis as Json,
        recommendations: scan.recommendations as Json,
        risk_level: scan.risk_level || 'low',
        scan_result: scan.scan_result ? scan.scan_result as Json : null,
      })
      .select()
      .single();

    if (error) {
      console.warn('[ORCHIA Supabase] Error saving scan result:', error.message);
      return null;
    }
    return data;
  },

  /**
   * Upload the first compressed photo of an AI Doctor consultation to the
   * user's private scan-history folder. Returns the storage object path.
   */
  async uploadScanHistoryImage(imageDataUrl: string): Promise<string | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;
    const response = await fetch(imageDataUrl);
    if (!response.ok) throw new Error('scan_image_read_failed');
    const blob = await response.blob();
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const contentType = allowedTypes.includes(blob.type) ? blob.type : 'image/jpeg';
    const extension = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage
      .from('ai-scan-history')
      .upload(path, blob, { contentType, upsert: false, cacheControl: '3600' });
    if (error) throw error;
    return path;
  },

  /**
   * Load the current user's private AI Doctor history. Storage object paths
   * are converted to short-lived signed URLs; legacy absolute URLs stay intact.
   */
  async getScanHistory(limit = 30): Promise<PlantScanRow[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from('plant_scans')
      .select('*')
      .eq('user_id', user.id)
      .eq('scan_type', 'ai_doctor')
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(100, limit)));
    if (error) throw error;
    return Promise.all((data ?? []).map(async (row) => {
      if (!row.image_url || row.image_url.startsWith('http://') || row.image_url.startsWith('https://')) return row;
      const { data: signed } = await supabase.storage
        .from('ai-scan-history')
        .createSignedUrl(row.image_url, 60 * 60);
      return { ...row, image_url: signed?.signedUrl ?? null };
    }));
  },

  /**
   * Save a standalone botanical identification. Only unlinked quick scans are
   * subject to the five-item rolling history; plant-linked records stay with
   * the plant passport and are never pruned by this method.
   */
  async saveScannerResult(scan: {
    plant_id?: string | null;
    image_url?: string | null;
    scan_result: unknown;
  }): Promise<PlantScanRow | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('plant_scans')
      .insert({
        user_id: user.id,
        plant_id: scan.plant_id || null,
        image_url: scan.image_url || null,
        scan_type: 'ai_scanner',
        health_score: null,
        status: 'identified',
        analysis: null,
        recommendations: null,
        risk_level: null,
        scan_result: scan.scan_result as Json,
      })
      .select()
      .single();
    if (error) {
      if (scan.image_url && !scan.image_url.startsWith('http://') && !scan.image_url.startsWith('https://')) {
        const { error: cleanupError } = await supabase.storage.from('ai-scan-history').remove([scan.image_url]);
        if (cleanupError) console.warn('[OrchiLife] Failed upload cleanup after Scanner insert error', cleanupError);
      }
      throw error;
    }

    // Keep five newest standalone scans. Never prune plant-linked records.
    if (!scan.plant_id) {
      const { data: oldRows, error: listError } = await supabase
        .from('plant_scans')
        .select('id,image_url')
        .eq('user_id', user.id)
        .eq('scan_type', 'ai_scanner')
        .is('plant_id', null)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(5, 1004);
      if (listError) {
        console.warn('[OrchiLife] Could not prune old Scanner history', listError.message);
        return data;
      }
      const ids = (oldRows ?? []).map((row) => row.id);
      const paths = (oldRows ?? []).map((row) => row.image_url)
        .filter((path): path is string => !!path && !path.startsWith('http://') && !path.startsWith('https://'));
      if (ids.length) {
        const { error: deleteError } = await supabase
          .from('plant_scans')
          .delete()
          .in('id', ids)
          .eq('user_id', user.id);
        if (deleteError) {
          console.warn('[OrchiLife] Could not delete old Scanner history rows', deleteError.message);
          return data;
        }
      }
      if (paths.length) {
        const { error: storageError } = await supabase.storage.from('ai-scan-history').remove(paths);
        if (storageError) console.warn('[OrchiLife] Old scanner photo cleanup failed', storageError);
      }
    }
    return data;
  },

  /** Attach an existing Scanner result to a collection plant so it is never pruned as a quick scan. */
  async linkScannerResultToPlant(scanId: string, plantId: string): Promise<PlantScanRow | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;
    const { data, error } = await supabase
      .from('plant_scans')
      .update({ plant_id: plantId })
      .eq('id', scanId)
      .eq('user_id', user.id)
      .eq('scan_type', 'ai_scanner')
      .select()
      .maybeSingle();
    if (error) throw error;
    return data;
  },

  /** Load the five newest standalone Scanner identifications for this user. */
  async getScannerHistory(): Promise<PlantScanRow[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from('plant_scans')
      .select('*')
      .eq('user_id', user.id)
      .eq('scan_type', 'ai_scanner')
      .is('plant_id', null)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(5);
    if (error) throw error;
    return Promise.all((data ?? []).map(async (row) => {
      if (!row.image_url || row.image_url.startsWith('http://') || row.image_url.startsWith('https://')) return row;
      const { data: signed } = await supabase.storage.from('ai-scan-history').createSignedUrl(row.image_url, 60 * 60);
      return { ...row, image_url: signed?.signedUrl ?? null };
    }));
  },

  /**
   * Save AI chat messages
   */
  async saveChatMessage(message: {
    role: 'user' | 'assistant';
    content: string;
    plant_id?: string | null;
  }): Promise<AIMessageRow | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('ai_messages')
      .insert({
        user_id: user.id,
        role: message.role,
        content: message.content,
        plant_id: message.plant_id || null,
      })
      .select()
      .single();

    if (error) {
      console.warn('[ORCHIA Supabase] Error saving message:', error.message);
      return null;
    }
    return data;
  },

  /**
   * Get AI Usage for current period (YYYY-MM)
   */
  async getAIUsage(): Promise<{ scan_count: number; chat_count: number; plan: string }> {
    const user = await this.getCurrentUser();
    if (!user) return { scan_count: 0, chat_count: 0, plan: 'free' };

    const period = new Date().toISOString().slice(0, 7); // '2025-05'
    
    // Fetch profile plan
    const { data: profile } = await supabase
      .from('profiles')
      .select('plan')
      .eq('id', user.id)
      .maybeSingle();

    const plan = profile?.plan || 'free';

    const { data: usage } = await supabase
      .from('ai_usage')
      .select('scan_count, chat_count')
      .eq('user_id', user.id)
      .eq('period', period)
      .maybeSingle();

    return {
      scan_count: usage?.scan_count || 0,
      chat_count: usage?.chat_count || 0,
      plan,
    };
  },
  /**
   * Server-authoritative AI limit check-and-increment (atomic, via RPC).
   * Returns the RPC result ({ allowed, remaining, scan_count, chat_count, plan, ai_limit }).
   * consume_ai_usage blocks (allowed=false, no increment) when a free user exhausts the
   * monthly limit and is unlimited for pro / master_pro.
   */
  async consumeAIUsage(
    type: 'scan' | 'chat'
  ): Promise<{
    allowed: boolean;
    remaining: number | null;
    scan_count: number;
    chat_count: number;
    plan: string;
    ai_limit: number;
  } | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .rpc('consume_ai_usage', { p_user_id: user.id, p_action: type });

    if (error) {
      console.warn('[ORCHIA Supabase] Error consuming AI usage:', error.message);
      return null;
    }

    const row = (data ?? [])[0];
    if (!row) return null;

    return {
      allowed: row.allowed,
      remaining: row.remaining,
      scan_count: row.scan_count,
      chat_count: row.chat_count,
      plan: row.plan,
      ai_limit: row.ai_limit,
    };
  },

  /**
   * Fetch care tasks
   */
  async getCareTasks(): Promise<CareTaskRow[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('care_tasks')
      .select('*')
      .order('due_at', { ascending: true });

    if (error) {
      console.warn('[ORCHIA Supabase] Error fetching tasks:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * Toggle task completion status
   */
  async toggleTaskCompleted(taskId: string, completed: boolean): Promise<boolean> {
    const user = await this.getCurrentUser();
    if (!user) return false;

    const { error } = await supabase
      .from('care_tasks')
      .update({ completed })
      .eq('id', taskId);

    return !error;
  }
};