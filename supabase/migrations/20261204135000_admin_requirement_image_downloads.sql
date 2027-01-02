drop policy if exists "Admins can view custom requirement images" on storage.objects;

create policy "Admins can view custom requirement images"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'custom-requirement-images'
  and exists (
    select 1
    from public.admin_users
    where admin_users.user_id = auth.uid()
  )
);
