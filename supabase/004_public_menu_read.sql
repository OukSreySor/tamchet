-- TamChet: let customers (not logged in) read a shop and its menu.
-- Safe to run more than once. Owners still change only their own shop (earlier rules).

drop policy if exists "anyone reads shops" on shops;
create policy "anyone reads shops" on shops for select to anon, authenticated using (true);

drop policy if exists "anyone reads menu items" on menu_items;
create policy "anyone reads menu items" on menu_items for select to anon, authenticated using (true);

drop policy if exists "anyone reads option groups" on option_groups;
create policy "anyone reads option groups" on option_groups for select to anon, authenticated using (true);

drop policy if exists "anyone reads options" on options;
create policy "anyone reads options" on options for select to anon, authenticated using (true);
