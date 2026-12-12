-- Multimodal visual similarity index for orchid reference images.
create extension if not exists vector with schema extensions;

alter table public.orchid_reference_images
  add column if not exists embedding extensions.vector(768),
  add column if not exists embedding_model text,
  add column if not exists embedded_at timestamptz;

create index if not exists orchid_reference_images_embedding_hnsw
  on public.orchid_reference_images
  using hnsw (embedding vector_cosine_ops)
  where review_status = 'approved' and embedding is not null;

create or replace function public.match_orchid_reference_images(
  query_embedding extensions.vector(768),
  match_count integer default 6
)
returns table (
  id uuid,
  image_url text,
  scientific_name text,
  genus text,
  creator_name text,
  license_code text,
  attribution_text text,
  source_page_url text,
  similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    r.id,
    r.image_url,
    r.scientific_name,
    r.genus,
    r.creator_name,
    r.license_code,
    r.attribution_text,
    r.source_page_url,
    (1 - (r.embedding <=> query_embedding))::double precision as similarity
  from public.orchid_reference_images r
  where r.review_status = 'approved'
    and r.embedding is not null
  order by r.embedding <=> query_embedding
  limit least(greatest(coalesce(match_count, 6), 1), 12);
$$;

revoke all on function public.match_orchid_reference_images(extensions.vector, integer) from public, anon;
grant execute on function public.match_orchid_reference_images(extensions.vector, integer) to authenticated;
