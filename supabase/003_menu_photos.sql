-- TamChet: storage for drink photos (run once in Supabase SQL Editor).
-- Photos live in a public bucket, in one folder per shop: menu-photos/{shop_id}/...
-- Anyone can view them (customers see them on the menu).
-- Only a shop's owner can add, change or delete files in their own shop's folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- The first folder in the file path must be a shop that this user owns.
create policy "owner reads own menu photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'menu-photos'
    and exists (select 1 from public.shops s
                where s.id::text = (storage.foldername(name))[1] and s.owner_id = (select auth.uid()))
  );

create policy "owner uploads own menu photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'menu-photos'
    and exists (select 1 from public.shops s
                where s.id::text = (storage.foldername(name))[1] and s.owner_id = (select auth.uid()))
  );

create policy "owner changes own menu photos" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'menu-photos'
    and exists (select 1 from public.shops s
                where s.id::text = (storage.foldername(name))[1] and s.owner_id = (select auth.uid()))
  )
  with check (
    bucket_id = 'menu-photos'
    and exists (select 1 from public.shops s
                where s.id::text = (storage.foldername(name))[1] and s.owner_id = (select auth.uid()))
  );

create policy "owner deletes own menu photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'menu-photos'
    and exists (select 1 from public.shops s
                where s.id::text = (storage.foldername(name))[1] and s.owner_id = (select auth.uid()))
  );
