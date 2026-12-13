-- Keep every AI Doctor scan in the owner's private history, whether or not
-- the scan was launched from a plant in the collection.
alter table public.plant_scans
  alter column plant_id drop not null,
  alter column image_url drop not null;

alter table public.plant_scans
  add column if not exists scan_result jsonb;

-- Scan photos are private and stored under the authenticated user's UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-scan-history', 'ai-scan-history', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ai_scan_history_insert_own" on storage.objects;
create policy "ai_scan_history_insert_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ai-scan-history'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "ai_scan_history_select_own" on storage.objects;
create policy "ai_scan_history_select_own"
on storage.objects for select to authenticated
using (
  bucket_id = 'ai-scan-history'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "ai_scan_history_delete_own" on storage.objects;
create policy "ai_scan_history_delete_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ai-scan-history'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
