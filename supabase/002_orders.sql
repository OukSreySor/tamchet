-- TamChet issue #5: remaining tables for ordering
-- Run once in Supabase SQL Editor.

-- 1. Dine-in tables (named dining_tables, because "tables" is confusing in SQL)
create table dining_tables (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  label text not null,                      -- what the QR shows, e.g. "5" or "Window 2"
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (shop_id, label)
);

-- 2. Orders
create table orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  order_date date not null default ((now() at time zone 'Asia/Phnom_Penh')::date),
  queue_number int not null,
  order_type text not null check (order_type in ('dine_in', 'pickup')),   -- delivery later
  table_id uuid references dining_tables(id) on delete set null,
  pickup_at timestamptz,                    -- null = as soon as possible
  customer_name text,
  customer_phone text,
  status text not null default 'new'
    check (status in ('new', 'making', 'ready', 'done', 'not_collected', 'cancelled')),
  payment_method text not null check (payment_method in ('khqr', 'counter')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  total int not null check (total >= 0),    -- smallest unit: cents or riel
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, order_date, queue_number),
  check (order_type = 'dine_in' or table_id is null)
);

-- 3. Items in an order (names and prices copied at order time, so menu edits never change old orders)
create table order_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid references menu_items(id) on delete set null,
  item_name text not null,
  base_price int not null check (base_price >= 0),
  quantity int not null check (quantity > 0),
  line_total int not null check (line_total >= 0)
);

-- 4. Options chosen for each item (also copied)
create table order_item_options (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  order_item_id uuid not null references order_items(id) on delete cascade,
  option_id uuid references options(id) on delete set null,
  group_name text not null,
  option_name text not null,
  extra_price int not null check (extra_price >= 0)
);

-- 5. Daily queue counter: one row per shop per day
create table daily_counters (
  shop_id uuid not null references shops(id) on delete cascade,
  counter_date date not null,
  last_number int not null default 0,
  primary key (shop_id, counter_date)
);

-- Gives the next queue number for a shop today (Cambodia time).
-- Two orders at the same moment can never get the same number,
-- because the insert-or-add-one happens as one step in the database.
create or replace function next_queue_number(p_shop_id uuid)
returns int
language sql
security definer
set search_path = ''
as $$
  insert into public.daily_counters (shop_id, counter_date, last_number)
  values (p_shop_id, (now() at time zone 'Asia/Phnom_Penh')::date, 1)
  on conflict (shop_id, counter_date)
  do update set last_number = public.daily_counters.last_number + 1
  returning last_number;
$$;

-- Only our future createOrder function may call it, not the public.
revoke execute on function next_queue_number(uuid) from public, anon, authenticated;

-- Indexes for the shop's order screen and lookups
create index orders_shop_status_idx on orders (shop_id, order_date, status);
create index order_items_order_idx on order_items (order_id);
create index order_item_options_item_idx on order_item_options (order_item_id);
create index dining_tables_shop_idx on dining_tables (shop_id);

-- Security rules
alter table dining_tables enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_item_options enable row level security;
alter table daily_counters enable row level security;   -- no rules = nobody but the function

-- Dining tables: anyone can read (the QR page shows the label), owners manage
create policy "dining tables are public" on dining_tables
  for select using (true);
create policy "owner manages dining tables" on dining_tables
  for all to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

-- Orders and their items: only the shop owner can read and change them.
-- Customers will create orders through a createOrder function later, not directly.
create policy "owner reads and updates orders" on orders
  for all to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

create policy "owner reads order items" on order_items
  for select to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

create policy "owner reads order item options" on order_item_options
  for select to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
