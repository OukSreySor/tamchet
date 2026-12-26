# Database

The database is PostgreSQL on Supabase. The SQL is in the [../supabase/](../supabase/) folder: `schema.sql`, then `001` to `015`, run in that order (see the README).

Every table that belongs to a shop has `shop_id`, so each shop only sees its own data (see row-level security in [architecture.md](architecture.md)).

Prices are **whole numbers in the smallest unit** (US cents or riel).

## Tables (as built in v1)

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
| brand_color | text | Colour of the customer's cup picture, like `#8b5e3c` (005) |
| khqr_url | text | Link to the shop's KHQR picture (006) |
| staff_lang | text | `km` or `en`, the owner's language, used for Telegram alerts (013) |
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

### dining_tables (002)

The shop's dine-in tables. Named `dining_tables` because "tables" is confusing in SQL.

| Field | Type | Meaning |
| --- | --- | --- |
| id | uuid | Table id |
| shop_id | uuid | Which shop |
| label | text | What the QR shows and opens, like `5` or `Window 2`. Unique per shop |
| sort_order | int | Position on the tables page |

### orders (002, with columns from 010, 011, 012, 014)

| Field | Type | Meaning |
| --- | --- | --- |
| id | uuid | Order id. Also the customer's private link to their status page |
| shop_id | uuid | Which shop |
| order_date | date | The day in Cambodia time |
| queue_number | int | Number for the day, starts at 1. Unique per shop per day |
| order_type | text | `dine_in` or `pickup` |
| table_id | uuid | The table, for dine-in only |
| pickup_at | timestamptz | Chosen pickup time (empty = as soon as possible) |
| customer_name, customer_phone | text | From checkout. Never shown to other customers |
| status | text | `new`, `making`, `ready`, `done`, `not_collected` or `cancelled` |
| payment_method | text | What the customer chose: `khqr` or `counter` |
| payment_status | text | `unpaid`, `paid`, or `refunded` (a paid order that was cancelled) |
| paid_by | text | How it was really paid: `cash` or `khqr` (014) |
| paid_at | timestamptz | When it was marked paid. Empty for orders paid before 014 |
| request_id | uuid | Made by the phone, unique per shop, so an order sent twice is saved once (014) |
| total | int | Order total, smallest unit |
| cancel_reason | text | Required when cancelled; the customer sees it. `tamchet:unpaid` = cancelled by the timed job, shown in the reader's language |
| alert_sent_at | timestamptz | When the Telegram alert went out (one alert per order) |
| ready_at | timestamptz | When it became ready, for the hold time |
| expected_ready_at | timestamptz | The first wait guess, for "taking longer than usual" |
| created_at, updated_at | timestamptz | When it was placed and last changed |

### order_items and order_item_options (002, 015)

Copies of what was ordered: item name, base price, quantity and line total; and for each item the group name, option name and extra price. Each option also keeps its place in the menu and its cup layer (015), so lists follow the menu and staff see the same cup. Menu changes never change old orders.

### daily_counters (002)

The last queue number per shop per day. No one reads it directly; only `place_order` uses it.

### shop_telegram (010)

Which Telegram chat gets each shop's alerts (`chat_id`, `chat_title`), plus a one-time `link_code` for connecting. Kept apart from `shops` because anyone can read `shops`.

## Database functions

| Function | Who calls it | What it does |
| --- | --- | --- |
| `place_order` (007, 014) | customers | Checks everything, prices from the database, queue number, saves the order |
| `get_order_status` (008) | customers | One order's status, without name or phone |
| `get_wait` (012, 014) | customers | Orders waiting and rough minutes; for an order also "late" |
| `link_telegram_chat`, `claim_order_alert` (010) | the website | Connects a chat; gets one order's alert once |
| `mark_not_collected` (011) | pg_cron every 5 minutes | Ready orders past the hold time become `not_collected` |
| `cancel_unpaid_pickups` (014) | pg_cron every 5 minutes | Cancels pickup orders still unpaid after 3 hours |
| `set_option_menu_place` (015) | trigger | Copies an option's place in the menu when it is ordered |
| `check_order_change` (009, 014) | trigger | Allows only the right status steps |
| `touch_order`, `broadcast_order_status` (008), `set_ready_at` (011), `set_expected_ready` (012, 014), `set_payment_details` (014) | triggers | Keep times right and tell the customer's page about changes |
| `owns_shop` (003), `next_queue_number` (002) | other rules | Photo storage check; next queue number |

## Security rules (row-level security)

- Anyone can read shops, menus and dining tables (the customer pages need them).
- An owner can add, change and delete only their own shop, menu and tables (001, 002), and read and change only their own orders.
- Customers never read the orders table. They use the functions above, which give out only what they need.
- Photos and the KHQR picture are in the public `menu-photos` storage bucket, in a folder per shop; only the owner can upload there (003).
