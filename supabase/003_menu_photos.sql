-- TamChet: storage for drink photos (run in Supabase SQL Editor; safe to run again).
-- Photos live in a public bucket, one folder per shop: menu-photos/{shop_id}/...
-- Anyone can view them. Only the shop's owner can add, change or delete them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- True when the logged-in user owns this shop. "security definer" lets it read
-- the shops table even if that table's own rules hide the row from storage checks.
create or replace function public.owns_shop(shop_id_text text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.shops
    where id::text = shop_id_text and owner_id = (select auth.uid())
  );
$$;

drop policy if exists "owner reads own menu photos" on storage.objects;
drop policy if exists "owner uploads own menu photos" on storage.objects;
drop policy if exists "owner changes own menu photos" on storage.objects;
drop policy if exists "owner deletes own menu photos" on storage.objects;

-- The first folder in the file path must be a shop that this user owns.
create policy "owner reads own menu photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'menu-photos' and public.owns_shop((storage.foldername(name))[1]));

create policy "owner uploads own menu photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-photos' and public.owns_shop((storage.foldername(name))[1]));

create policy "owner changes own menu photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'menu-photos' and public.owns_shop((storage.foldername(name))[1]))
  with check (bucket_id = 'menu-photos' and public.owns_shop((storage.foldername(name))[1]));

create policy "owner deletes own menu photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-photos' and public.owns_shop((storage.foldername(name))[1]));
