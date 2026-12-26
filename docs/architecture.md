# Architecture: how TamChet is built

## Overview

```
Customer's phone (browser)        Shop's phone or tablet (browser)
        |                                   |
        v                                   v
   Next.js app on Vercel  <---------->  Supabase
   (pages + server code)               (PostgreSQL database, login,
        |                               realtime updates, file storage)
        v
   Telegram Bot API (new order alerts to the shop)
```

- The **Next.js app** shows the pages and runs the server code. The most important rules (saving an order, moving its status) live in database functions, so a future mobile app uses the same rules.
- **Supabase** stores the data, handles shop owner login, pushes live updates (realtime), and stores logos and photos.
- **Telegram** sends the shop a message for each new order.

## Tech choices and why

### Next.js + TypeScript (web app)

- Pages are rendered on the server, so they open fast on cheap phones and slow mobile connections. That matters for customers scanning a QR code at the counter.
- Works well with the Motion library for the cup animation.
- Very large community, so answers and examples are easy to find.
- TypeScript catches mistakes (like a price stored as text) before the code runs.
- SvelteKit was a close second. Next.js won on community size and libraries.

### Supabase / PostgreSQL (data)

- Our data is relational: shops have menu items, items have option groups, orders have items and chosen options. A relational database fits this better than a NoSQL one, and sales questions ("total paid today") are simple SQL.
- Supabase gives us realtime updates, login, file storage and row-level security in one place, so we write less code.
- It is open source and can be self-hosted with Docker later, unlike Firebase. That keeps the door open to moving to our own server.

### Vercel (hosting)

- Free plan, and it deploys automatically every time we push to GitHub.

### Telegram Bot API (alerts)

- Shops in Cambodia already use Telegram every day, and the bot API is free.

We use free plans for now.

## Secrets

All keys live in `.env.local` (on your computer) and in Vercel's environment variables. They are never committed, because the repository is public. The app only uses Supabase's publishable key; what each visitor may read or change is decided by row-level security and database functions, not by a secret key. The Telegram bot token is only used in server code.

## Multi-tenant: many shops, one app

- Each shop has its own address: `/s/{slug}` (for example `/s/happy-tea`).
- Every table that belongs to a shop has a `shop_id` column.
- **Row-level security (RLS)** in Supabase makes sure a shop owner can only see and change their own shop's data. Anyone can read a shop's public menu.

## Growth rules (keep these in every step)

These rules keep the app easy to grow later without rewriting it:

1. **General option model.** Options are not hard-coded to drinks. A menu item has option groups, and option groups have options. Each menu item has a `mode` field: `order`, `booking` or `made_to_order`, so nails and clothes shops can be added later.
2. **Order type field.** Orders have a type: `dine_in` or `pickup` now; `delivery` can be added later.
3. **Payment is a separate module** with a fixed interface (for example `startPayment(order)` and `confirmPayment(order)`). Version 1 uses "show KHQR + staff taps paid". Bank services plug in later behind the same interface.
4. **Khmer and English from the start.** All text the user sees comes from translation files, not written straight into the pages.
5. **Back end usable by a future mobile app.** Business logic (like `place_order`) lives in database functions that any client can call, not inside page components.

## Folders (as built in v1)

```
src/
  app/
    s/[slug]/          customer shop page, drink builder, checkout, order status;
                       customer-ui.tsx holds the frame and buttons they share
    dashboard/         shop owner pages (menu manager, orders, sales, table QR codes)
    login/, lang/      owner login, owner language switch
  components/          the cup picture, used by several pages
  lib/                 shared rules: prices (money.ts), builder, cart, payment.ts,
                       order steps, wait time, sales, tables, Telegram, Supabase clients
  i18n/                km.json, en.json (customers); owner-km.json, owner-en.json (shop side)
supabase/
  schema.sql, 001-015  database tables, security rules and functions, run in order
```
