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
      })
      .select()
      .single();

    if (error) {
      console.warn('[ORCHIA Supabase] Error saving scan result:', error.message);
      return null;
    }

    // Also record usage increment
    await this.incrementAIUsage('scan');

    return data;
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

    if (message.role === 'user') {
      await this.incrementAIUsage('chat');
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
   * Increment AI Usage safely
   */
  async incrementAIUsage(type: 'scan' | 'chat') {
    const user = await this.getCurrentUser();
    if (!user) return;

    const period = new Date().toISOString().slice(0, 7);

    const { data: existing } = await supabase
      .from('ai_usage')
      .select('id, scan_count, chat_count')
      .eq('user_id', user.id)
      .eq('period', period)
      .maybeSingle();

    if (existing) {
      await supabase
        .from('ai_usage')
        .update({
          scan_count: type === 'scan' ? (existing.scan_count || 0) + 1 : existing.scan_count,
          chat_count: type === 'chat' ? (existing.chat_count || 0) + 1 : existing.chat_count,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
    } else {
      await supabase
        .from('ai_usage')
        .insert({
          user_id: user.id,
          period,
          scan_count: type === 'scan' ? 1 : 0,
          chat_count: type === 'chat' ? 1 : 0,
        });
    }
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