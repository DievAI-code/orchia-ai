import { supabase } from '@/integrations/supabase/client';

export type PaymentPackage = {
  code: string;
  title_ru: string;
  title_en: string;
  amount_kopecks: number;
  credit_grant: number;
  unlimited_days: number;
};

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
  package_title_ru_snapshot: string | null;
  package_title_en_snapshot: string | null;
};

export type PaymentSettings = {
  sbp_phone: string;
  recipient_name: string;
  bank_name: string;
  qr_image_url: string | null;
  instructions_ru: string;
  instructions_en: string;
  enabled: boolean;
};

// The generated schema types intentionally lag newly deployed migrations.
// This small boundary contains the casts; data is still fetched from Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- generated types are refreshed separately after DB deploys.
const table = (name: string): any => supabase.from(name as never);
const rpc = <T>(name: string, args?: Record<string, unknown>) =>
  supabase.rpc(name as never, args as never) as unknown as Promise<{ data: T | null; error: { message: string } | null }>;

export const paymentService = {
  async publicSettings() {
    const { data, error } = await table('payment_settings').select('*').eq('enabled', true).limit(1).maybeSingle();
    if (error) throw error;
    return data as PaymentSettings | null;
  },
  async packages() {
    const { data, error } = await table('payment_packages').select('*').eq('active', true).order('amount_kopecks');
    if (error) throw error;
    return (data ?? []) as PaymentPackage[];
  },
  async createRequest(code: string) {
    const { data, error } = await rpc<PaymentRequest>('create_payment_request', { p_package_code: code });
    if (error) throw error;
    return data!;
  },
  async myRequests() {
    const { data, error } = await table('payment_requests').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as PaymentRequest[];
  },
};
