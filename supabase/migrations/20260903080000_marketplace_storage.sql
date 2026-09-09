insert into storage.buckets (id, name, public)
values ('marketplace-images', 'marketplace-images', true)
on conflict (id) do nothing;

create policy "marketplace images public read" on storage.objects
for select to public using (bucket_id = 'marketplace-images');
create policy "marketplace images own upload" on storage.objects
for insert to authenticated with check (bucket_id = 'marketplace-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "marketplace images own update" on storage.objects
for update to authenticated using (bucket_id = 'marketplace-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "marketplace images own delete" on storage.objects
for delete to authenticated using (bucket_id = 'marketplace-images' and (storage.foldername(name))[1] = auth.uid()::text);