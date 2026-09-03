import { supabase } from '@/integrations/supabase/client';

export interface MarketplaceListing {
  id: string; user_id: string; title: string; description: string; price: number;
  currency: string; photos: string[]; status: string; created_at: string; updated_at: string;
  seller?: { name: string | null; nickname: string | null; avatar_url: string | null };
}
const table = () => supabase.from('marketplace_listings' as any);
const listingFields = 'id,user_id,title,description,price,currency,photos,status,created_at,updated_at';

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
export const marketplaceService = {
  async list(): Promise<MarketplaceListing[]> {
    const { data, error } = await table().select(listingFields).order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as unknown as MarketplaceListing[];
    const ids = [...new Set(rows.map((row) => row.user_id))];
    if (!ids.length) return rows;
    const { data: profiles, error: profileError } = await supabase.from('profiles').select('id,name,nickname,avatar_url').in('id', ids);
    if (profileError) throw profileError;
    const byId = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    return rows.map((row) => ({ ...row, seller: byId.get(row.user_id) }));
  },
  async save(input: Omit<MarketplaceListing, 'id'|'user_id'|'created_at'|'updated_at'|'seller'> & { photoFiles?: File[] }, id?: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('AUTH_REQUIRED');
    const { photoFiles = [], ...listing } = input;
    const uploaded = photoFiles.length ? await uploadPhotos(photoFiles, user.id) : [];
    const persistedPhotos = (listing.photos ?? []).filter((photo) => !photo.startsWith('blob:') && !photo.startsWith('data:'));
    const payload = { ...listing, photos: [...persistedPhotos, ...uploaded], user_id: user.id };
    const result = id ? await table().update(payload).eq('id', id).select().single() : await table().insert(payload).select().single();
    if (result.error) throw result.error;
    return result.data as unknown as MarketplaceListing;
  },
  async remove(id: string) { const { error } = await table().delete().eq('id', id); if (error) throw error; },
};