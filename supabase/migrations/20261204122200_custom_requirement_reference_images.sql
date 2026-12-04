alter table if exists public.custom_requirement_submissions
  add column if not exists reference_image_paths text[] not null default '{}';

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'custom-requirement-images',
  'custom-requirement-images',
  false,
  5242880,
  array['image/jpeg', 'image/png']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Allow anonymous custom requirement image uploads" on storage.objects;

create policy "Allow anonymous custom requirement image uploads"
on storage.objects
for insert
to anon, authenticated
with check (
  bucket_id = 'custom-requirement-images'
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png)$'
);
