# Database

The database is PostgreSQL on Supabase. The SQL is in [../supabase/schema.sql](../supabase/schema.sql).

Every table that belongs to a shop has `shop_id`, so each shop only sees its own data (see row-level security in [architecture.md](architecture.md)).

Prices are **whole numbers in the smallest unit** (US cents or riel).

## Created so far

### shops

One row per shop.

| Field | Type | Meaning |
| --- | --- | --- |
| id | uuid | Shop id (made automatically) |
| owner_id | uuid | The Supabase user who owns the shop. If the user is deleted, the shop is deleted too |
| name | text | Shop name shown to customers |
| slug | text, unique | Short name used in the address, for example `happy-tea` in `/s/happy-tea` |
| logo_url | text | Link to the logo in Supabase storage |
| currency | text | `USD` or `KHR` (default `USD`) |
| hold_minutes | int | How long a ready order waits before it becomes "not collected" (default 30) |
| avg_minutes_per_item | int | Average minutes to make one item, used for the wait time (default 2) |
| is_open | boolean | Whether the shop is taking orders now (default true) |
| created_at | timestamptz | When the shop was created |

### menu_items

One row per item on the menu (for example "Brown Sugar Milk Tea").

| Field | Type | Meaning |
| --- | --- | --- |
| id | uuid | Item id |
| shop_id | uuid | Which shop it belongs to |
| name | text | Item name |
| description | text | Short description |
| photo_url | text | Link to the real menu photo |
| base_price | int, >= 0 | Price before options, in the smallest unit |
| mode | text | `order`, `booking` or `made_to_order` (default `order`). Only `order` is used in v1 |
| is_available | boolean | Shown on the menu or not (default true) |
| sort_order | int | Position on the menu (default 0) |
| created_at | timestamptz | When it was added |

### option_groups

A group of choices for one menu item (for example "Size", "Sugar", "Toppings").

| Field | Type | Meaning |
| --- | --- | --- |
| id | uuid | Group id |
| shop_id | uuid | Which shop |
| menu_item_id | uuid | Which menu item. Deleting the item deletes its groups |
| name | text | Group name |
| min_select | int | Fewest options the customer must pick (default 0) |
| max_select | int | Most options the customer can pick (default 1). Must be >= min_select |
| sort_order | int | Position in the builder |

### options

One choice inside a group (for example "Large", "50% sugar", "Pearls").

| Field | Type | Meaning |
| --- | --- | --- |
| id | uuid | Option id |
| shop_id | uuid | Which shop |
| option_group_id | uuid | Which group. Deleting the group deletes its options |
| name | text | Option name |
| extra_price | int, >= 0 | Added to the item price (default 0) |
| preview_layer | text | Which picture layer this option changes in the cup preview |
| is_available | boolean | Can be chosen or not (default true) |
| sort_order | int | Position in the group |

## Planned (not created yet)

| Table | Purpose |
| --- | --- |
| tables | The shop's tables and their QR codes (table number) |
| orders | One row per order: shop, queue number, order type (`dine_in` / `pickup`), table or pickup time, phone number, status, payment status, total, cancel reason, timestamps |
| order_items | Items in an order, with quantity and a snapshot of name and price |
| order_item_options | Options chosen for each order item, with a snapshot of name and extra price |
| daily queue counter | The next queue number per shop per day (Cambodia time) |
| opening hours | When each shop is open |

Row-level security (RLS) policies are also still to do: anyone can read a shop's public menu, and only the owner can change their own shop's data.
