import { supabase } from '@/integrations/supabase/client';

export interface PublicSiteStats {
  registeredUsers: number;
  onlineUsers: number;
  newUsers30d: number;
}

export const siteStatsService = {
  async getPublicStats(): Promise<PublicSiteStats> {
    const { data, error } = await supabase.rpc('get_public_site_stats');
    if (error) throw error;

    const row = data?.[0];
    if (!row) throw new Error('Public site statistics are unavailable');

    return {
      registeredUsers: Number(row.registered_users) || 0,
      onlineUsers: Number(row.online_users) || 0,
      newUsers30d: Number(row.new_users_30d) || 0,
    };
  },
};
