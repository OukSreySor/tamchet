-- TamChet database schema (Supabase / PostgreSQL)
-- Tables created so far. Prices are whole numbers in the smallest unit (US cents or riel).
-- Planned next: tables, orders, order_items, order_item_options, daily queue counter,
-- opening hours, and row-level security policies.

create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text not null unique,
  logo_url text,
  currency text not null default 'USD' check (currency in ('USD', 'KHR')),
  hold_minutes int not null default 30,
  avg_minutes_per_item int not null default 2,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null,
  description text,
  photo_url text,
  base_price int not null check (base_price >= 0),
  mode text not null default 'order' check (mode in ('order', 'booking', 'made_to_order')),
  is_available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table option_groups (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  menu_item_id uuid not null references menu_items(id) on delete cascade,
  name text not null,
  min_select int not null default 0,
  max_select int not null default 1,
  sort_order int not null default 0,
  check (min_select >= 0 and max_select >= min_select)
);

create table options (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  option_group_id uuid not null references option_groups(id) on delete cascade,
  name text not null,
  extra_price int not null default 0 check (extra_price >= 0),
  preview_layer text,
  is_available boolean not null default true,
  sort_order int not null default 0
);
