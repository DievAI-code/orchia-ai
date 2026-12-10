import { supabase } from '@/integrations/supabase/client';

export type PaymentRequest = {
  id: string;
  user_id: string;
  amount_kopecks: number;
  currency: 'RUB';
  payment_code: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
  created_at: string;
  rejection_reason: string | null;
  sbp_phone_snapshot: string;
  recipient_name_snapshot: string;
  bank_name_snapshot: string;
  requested_access: 'support_only' | 'assistant' | 'doctor' | 'scanner' | 'all_ai';
};

export type PaymentSettings = {
  sbp_phone: string;
  recipient_name: string;
  bank_name: string;
  instructions_ru: string;
  instructions_en: string;
  enabled: boolean;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- generated Supabase table types are refreshed separately.\nconst table = (name: string): any => supabase.from(name as never);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = <T>(name: string, args?: Record<string, unknown>) =>
  supabase.rpc(name as never, args as never) as unknown as Promise<{ data: T | null; error: { message: string } | null }>;

export const paymentService = {
  async publicSettings() {
    const { data, error } = await table('payment_settings').select('*').eq('enabled', true).limit(1).maybeSingle();
    if (error) throw error;
    return data as PaymentSettings | null;
  },
  async createRequest(amountRubles: number, requestedAccess: PaymentRequest['requested_access']) {
    const amount = Math.round(amountRubles * 100);
    const { data, error } = await rpc<PaymentRequest>('create_support_request', {
      p_amount_kopecks: amount,
      p_requested_access: requestedAccess,
    });
    if (error) throw error;
    return data!;
  },
  async myRequests() {
    const { data, error } = await table('payment_requests').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as PaymentRequest[];
  },
};
