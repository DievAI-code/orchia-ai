import { supabase } from '@/integrations/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';

type DbProfileSummary = { id: string; name: string | null; nickname: string | null; avatar_url?: string | null };
type DbListingSummary = { id: string; title: string; photos?: string[]; user_id?: string };
type ExchangeProposalRow = { id: string; listing_id: string; offered_listing_id: string | null; proposer_id: string; message: string; status: string };
type ExchangeDealRow = { id: string; listing_id: string; offered_listing_id: string | null; owner_id: string; proposer_id: string; status: string };

export type ListingType = 'sale' | 'exchange' | 'sale_or_exchange';
export interface MarketplaceListing {
  id: string;
  user_id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  photos: string[];
  status: string;
  listing_type: ListingType;
  desired_exchange: string;
  linked_plant_id: string | null;
  created_at: string;
  updated_at: string;
  seller?: { name: string | null; nickname: string | null; avatar_url: string | null };
}
export interface MarketplaceOrder {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  price_snapshot: number;
  currency_snapshot: string;
  commission_kopecks: number;
  payment_code: string;
  status: string;
  payment_submitted_at: string | null;
  paid_at: string | null;
  buyer_completed_at: string | null;
  seller_completed_at: string | null;
  created_at: string;
  listing?: { title: string; photos: string[] };
  buyer?: { name: string | null; nickname: string | null };
  seller?: { name: string | null; nickname: string | null };
}
export interface MarketplacePaymentInfo {
  payment_code: string;
  commission_kopecks: number;
  sbp_phone: string;
  recipient_name: string;
  bank_name: string;
}
export interface MarketplaceSettings {
  commission_kopecks: number;
  sbp_phone: string;
  recipient_name: string;
  bank_name: string;
  enabled: boolean;
}

export interface MarketplaceExchangeReport {
  id: string;
  deal_id: string;
  reporter_id: string;
  category: string;
  details: string;
  status: string;
  admin_note?: string | null;
  created_at: string;
}
const db = supabase as unknown as SupabaseClient;
const listingTable = () => db.from('marketplace_listings');
const listingFields = 'id,user_id,title,description,price,currency,photos,status,listing_type,desired_exchange,linked_plant_id,created_at,updated_at';

async function uploadPhotos(files: File[], userId: string): Promise<string[]> {
  const paths: string[] = [];
  for (const file of files) {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('marketplace-images').upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    const { data } = supabase.storage.from('marketplace-images').getPublicUrl(path);
    paths.push(data.publicUrl);
  }
  return paths;
}

async function enrichOrders(rows: MarketplaceOrder[]): Promise<MarketplaceOrder[]> {
  if (!rows.length) return rows;
  const listingIds = [...new Set(rows.map(row => row.listing_id))];
  const userIds = [...new Set(rows.flatMap(row => [row.buyer_id, row.seller_id]))];
  const [{ data: listings }, { data: profiles }] = await Promise.all([
    db.from('marketplace_listings').select('id,title,photos').in('id', listingIds),
    db.from('profiles').select('id,name,nickname').in('id', userIds),
  ]);
  const listingRows = (listings ?? []) as DbListingSummary[];
  const profileRows = (profiles ?? []) as DbProfileSummary[];
  const listingMap = new Map<string, NonNullable<MarketplaceOrder['listing']>>(
    listingRows.map(row => [row.id, {
      title: row.title,
      photos: Array.isArray(row.photos) ? row.photos : [],
    }] as const),
  );
  const profileMap = new Map<string, { name: string | null; nickname: string | null }>(
    profileRows.map(row => [row.id, {
      name: row.name,
      nickname: row.nickname,
    }] as const),
  );
  return rows.map(row => ({
    ...row,
    listing: listingMap.get(row.listing_id),
    buyer: profileMap.get(row.buyer_id),
    seller: profileMap.get(row.seller_id),
  }));
}

export const marketplaceService = {
  async list(): Promise<MarketplaceListing[]> {
    const { data, error } = await listingTable().select(listingFields).neq('status', 'removed').order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as MarketplaceListing[];
    const ids = [...new Set(rows.map(row => row.user_id))];
    if (!ids.length) return rows;
    const { data: profiles, error: profileError } = await db.from('profiles').select('id,name,nickname,avatar_url').in('id', ids);
    if (profileError) throw profileError;
    const profileRows = (profiles ?? []) as DbProfileSummary[];
    const byId = new Map<string, NonNullable<MarketplaceListing['seller']>>(
      profileRows.map(profile => [profile.id, {
        name: profile.name,
        nickname: profile.nickname,
        avatar_url: profile.avatar_url ?? null,
      }] as const),
    );
    return rows.map(row => ({ ...row, seller: byId.get(row.user_id) }));
  },
  async save(input: Omit<MarketplaceListing, 'id'|'user_id'|'created_at'|'updated_at'|'seller'> & { photoFiles?: File[] }, id?: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('AUTH_REQUIRED');
    const { photoFiles = [], ...listing } = input;
    if (listing.listing_type !== 'exchange' && (listing.currency !== 'RUB' || Number(listing.price) <= 0)) {
      throw new Error('SALE_REQUIRES_RUB_PRICE');
    }
    const uploaded = photoFiles.length ? await uploadPhotos(photoFiles, user.id) : [];
    const persistedPhotos = (listing.photos ?? []).filter((photo: string) => !photo.startsWith('blob:') && !photo.startsWith('data:'));
    const payload = { ...listing, photos: [...persistedPhotos, ...uploaded], user_id: user.id };
    const result = id
      ? await listingTable().update(payload).eq('id', id).eq('user_id', user.id).select(listingFields).single()
      : await listingTable().insert(payload).select(listingFields).single();
    if (result.error) throw result.error;
    return result.data as MarketplaceListing;
  },
  async remove(id: string) {
    const { error } = await db.rpc('archive_marketplace_listing', { p_listing_id: id });
    if (error) throw error;
  },
  async publicCommission(): Promise<number> {
    const { data, error } = await db.rpc('get_marketplace_commission');
    if (error) throw error;
    return Number(data ?? 15000);
  },
  async checkoutEnabled(): Promise<boolean> {
    const { data, error } = await db.rpc('get_marketplace_checkout_enabled');
    if (error) throw error;
    return Boolean(data);
  },
  async listOrders(): Promise<MarketplaceOrder[]> {
    const { data, error } = await db.from('marketplace_orders').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return enrichOrders((data ?? []) as MarketplaceOrder[]);
  },
  async createOrder(listingId: string): Promise<string> {
    const { data, error } = await db.rpc('create_marketplace_order', { p_listing_id: listingId });
    if (error) throw error;
    return data as string;
  },
  async respondOrder(orderId: string, accept: boolean): Promise<void> {
    const { error } = await db.rpc('respond_marketplace_order', { p_order_id: orderId, p_accept: accept });
    if (error) throw error;
  },
  async cancelOrder(orderId: string): Promise<void> {
    const { error } = await db.rpc('cancel_marketplace_order', { p_order_id: orderId });
    if (error) throw error;
  },
  async paymentInfo(orderId: string): Promise<MarketplacePaymentInfo> {
    const { data, error } = await db.rpc('get_marketplace_payment_info', { p_order_id: orderId });
    if (error) throw error;
    return (Array.isArray(data) ? data[0] : data) as MarketplacePaymentInfo;
  },
  async submitPayment(orderId: string): Promise<void> {
    const { error } = await db.rpc('submit_marketplace_fee_payment', { p_order_id: orderId });
    if (error) throw error;
  },
  async confirmCompletion(orderId: string): Promise<void> {
    const { error } = await db.rpc('confirm_marketplace_order_completion', { p_order_id: orderId });
    if (error) throw error;
  },
  async startChat(otherUserId: string): Promise<string> {
    const { data, error } = await supabase.rpc('start_conversation', { p_other_user_id: otherUserId });
    if (error) throw error;
    return data;
  },
  async adminSettings(): Promise<MarketplaceSettings> {
    const { data, error } = await db.from('marketplace_settings').select('commission_kopecks,sbp_phone,recipient_name,bank_name,enabled').eq('id', true).single();
    if (error) throw error;
    return data as MarketplaceSettings;
  },
  async adminUpdateSettings(settings: MarketplaceSettings): Promise<void> {
    const { error } = await db.rpc('admin_update_marketplace_settings', {
      p_commission_kopecks: settings.commission_kopecks,
      p_sbp_phone: settings.sbp_phone,
      p_recipient_name: settings.recipient_name,
      p_bank_name: settings.bank_name,
      p_enabled: settings.enabled,
    });
    if (error) throw error;
  },
  async adminConfirmPayment(orderId: string): Promise<void> {
    const { error } = await db.rpc('admin_confirm_marketplace_fee', { p_order_id: orderId });
    if (error) throw error;
  },
  async adminRejectPayment(orderId: string): Promise<void> {
    const { error } = await db.rpc('admin_reject_marketplace_fee', { p_order_id: orderId });
    if (error) throw error;
  },

  async listExchangeProposals() {
    const { data, error } = await db.from('marketplace_exchange_proposals').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as ExchangeProposalRow[];
    const listingIds = [...new Set(rows.flatMap(row => [row.listing_id, row.offered_listing_id].filter((id): id is string => typeof id === 'string')))];
    const userIds = [...new Set(rows.map(row => row.proposer_id))];
    const [{ data: listings }, { data: profiles }] = await Promise.all([
      listingIds.length ? listingTable().select('id,user_id,title').in('id', listingIds) : Promise.resolve({ data: [] }),
      userIds.length ? db.from('profiles').select('id,name,nickname').in('id', userIds) : Promise.resolve({ data: [] }),
    ]);
    const listingRows = (listings ?? []) as DbListingSummary[];
    const profileRows = (profiles ?? []) as DbProfileSummary[];
    const listingMap = new Map<string, DbListingSummary>(listingRows.map(row => [row.id, row]));
    const profileMap = new Map<string, DbProfileSummary>(profileRows.map(row => [row.id, row]));
    return rows.map(row => ({
      ...row,
      listing: listingMap.get(row.listing_id) ?? null,
      offered_listing: row.offered_listing_id ? listingMap.get(row.offered_listing_id) ?? null : null,
      proposer: profileMap.get(row.proposer_id) ?? null,
    }));
  },
  async listExchangeDeals() {
    const { data, error } = await db.from('marketplace_exchange_deals').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as ExchangeDealRow[];
    const listingIds = [...new Set(rows.flatMap(row => [row.listing_id, row.offered_listing_id].filter((id): id is string => typeof id === 'string')))];
    const userIds = [...new Set(rows.flatMap(row => [row.owner_id, row.proposer_id]))];
    const [{ data: listings }, { data: profiles }] = await Promise.all([
      listingIds.length ? listingTable().select('id,title').in('id', listingIds) : Promise.resolve({ data: [] }),
      userIds.length ? db.from('profiles').select('id,name,nickname').in('id', userIds) : Promise.resolve({ data: [] }),
    ]);
    const listingRows = (listings ?? []) as DbListingSummary[];
    const profileRows = (profiles ?? []) as DbProfileSummary[];
    const listingMap = new Map<string, DbListingSummary>(listingRows.map(row => [row.id, row]));
    const profileMap = new Map<string, DbProfileSummary>(profileRows.map(row => [row.id, row]));
    return rows.map(row => ({
      ...row,
      listing: listingMap.get(row.listing_id) ?? null,
      offered_listing: row.offered_listing_id ? listingMap.get(row.offered_listing_id) ?? null : null,
      owner: profileMap.get(row.owner_id) ?? null,
      proposer: profileMap.get(row.proposer_id) ?? null,
    }));
  },
  async createExchangeProposal(listingId: string, offeredListingId: string | null, message: string) {
    const { data, error } = await db.rpc('create_marketplace_exchange_proposal', { p_listing_id: listingId, p_offered_listing_id: offeredListingId, p_message: message });
    if (error) throw error;
    return data as string;
  },
  async respondExchangeProposal(proposalId: string, accept: boolean) {
    const { error } = await db.rpc(accept ? 'accept_marketplace_exchange_proposal' : 'decline_marketplace_exchange_proposal', { p_proposal_id: proposalId });
    if (error) throw error;
  },
  async cancelExchangeProposal(proposalId: string) {
    const { error } = await db.rpc('cancel_marketplace_exchange_proposal', { p_proposal_id: proposalId });
    if (error) throw error;
  },
  async dispatchExchangeDeal(dealId: string) {
    const { error } = await db.rpc('mark_marketplace_exchange_dispatched', { p_deal_id: dealId });
    if (error) throw error;
  },
  async confirmExchangeReceived(dealId: string) {
    const { error } = await db.rpc('confirm_marketplace_exchange_received', { p_deal_id: dealId });
    if (error) throw error;
  },
  async cancelExchangeDeal(dealId: string) {
    const { error } = await db.rpc('cancel_marketplace_exchange_deal', { p_deal_id: dealId });
    if (error) throw error;
  },
  async exchangeChat(dealId: string): Promise<string> {
    const { data, error } = await db.rpc('get_or_create_marketplace_exchange_chat', { p_deal_id: dealId });
    if (error) throw error;
    return data as string;
  },
  async reportExchangeIssue(dealId: string, category: string, details: string): Promise<string> {
    const { data, error } = await db.rpc('report_marketplace_exchange_issue', { p_deal_id: dealId, p_category: category, p_details: details });
    if (error) throw error;
    return data as string;
  },
  async listExchangeReports(): Promise<MarketplaceExchangeReport[]> {
    const { data, error } = await db.from('marketplace_exchange_reports').select('id,deal_id,reporter_id,category,details,status,admin_note,created_at').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as MarketplaceExchangeReport[];
  },
  async updateExchangeReport(reportId: string, status: string, adminNote: string): Promise<void> {
    const { error } = await db.rpc('admin_update_marketplace_exchange_report', { p_report_id: reportId, p_status: status, p_admin_note: adminNote });
    if (error) throw error;
  },
};
