-- TamChet: security rules for the first four tables (shops, menu_items, option_groups, options).
-- Run once in Supabase SQL Editor, right after schema.sql, on a NEW project.
-- (On the first project these rules were typed straight into the SQL Editor; this
-- file keeps them in the repo so a new project gets them too. Safe to run again.)
--
-- A shop owner can only add, change or delete their own shop and its menu.
-- Customers' read access comes later in 004_public_menu_read.sql.

alter table shops enable row level security;
alter table menu_items enable row level security;
alter table option_groups enable row level security;
alter table options enable row level security;

drop policy if exists "owner manages own shop" on shops;
create policy "owner manages own shop" on shops
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "owner manages own menu items" on menu_items;
create policy "owner manages own menu items" on menu_items
  for all to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

drop policy if exists "owner manages own option groups" on option_groups;
create policy "owner manages own option groups" on option_groups
  for all to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

drop policy if exists "owner manages own options" on options;
create policy "owner manages own options" on options
  for all to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
