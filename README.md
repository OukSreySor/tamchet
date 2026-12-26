# TamChet (តាមចិត្ត)

**TamChet** means "as you like" in Khmer.

TamChet is a simple order page for small shops in Cambodia. Customers build their own item (for example a bubble tea: size, sugar, ice, toppings), watch a picture of it and the price change live, and pay. The shop gets a clear order straight away, without a long chat in Messenger or Telegram.

Each shop gets its own order page and its own dashboard (a multi-tenant SaaS). TamChet is **not** a delivery marketplace: there is no cut per order, and the shop keeps its own customers.

The first category is **bubble tea and drinks**.

## Stack

| Part | Tool |
| --- | --- |
| Web app | Next.js (App Router) + TypeScript + Tailwind CSS |
| Database, login, realtime, file storage | Supabase (PostgreSQL) |
| Hosting | Vercel (deploys automatically from `main`) |
| New order alerts | Telegram Bot API |

Why these were chosen is explained in [docs/architecture.md](docs/architecture.md).

## What version 1 does

- **Customers** (no app, no login): open the shop page from a table QR, the counter QR or a Facebook link, build a drink and watch the cup and price change, choose dine-in or pickup (now or at a time), pay by the shop's KHQR or at the counter, then follow their queue number live. They also see how busy the shop is. Khmer or English.
- **Shop owners**: sign up, create a shop, manage the menu (drinks, photos, option groups, prices), print table QR codes, run the live order screen, get a Telegram message for every order, and see today's sales. Khmer or English.

## Run it on your computer

You need Node.js 20 or newer and a free Supabase project.

```bash
git clone https://github.com/OukSreySor/tamchet.git
cd tamchet
npm install
npm run dev
```

Then open http://localhost:3000.

### Secret keys

Keys go in a file called `.env.local` in the project folder. That file is ignored by git, so it is never pushed. **Never put a key in the code**, because this repository is public.

```bash
# .env.local (example, fill in your own values)
NEXT_PUBLIC_SUPABASE_URL=            # Supabase > Project Settings > API
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= # the publishable (public) key, same page
TELEGRAM_BOT_TOKEN=                  # from @BotFather in Telegram
NEXT_PUBLIC_SITE_URL=                # optional, e.g. https://your-site.vercel.app (used in QR codes)
```

Without `TELEGRAM_BOT_TOKEN` everything still works, but there are no Telegram alerts. Without `NEXT_PUBLIC_SITE_URL`, QR codes use the address you opened the dashboard with.

### Set up the database

In Supabase, open **SQL Editor** and run these files from the `supabase/` folder, one at a time, in this order:

1. `schema.sql` (the first tables)
2. `001_owner_rules.sql` (owners only change their own shop)
3. `002_orders.sql` to `015_option_order.sql`, in number order

`011_hold_time.sql` turns on **pg_cron** (free, built into Supabase) and adds a job that runs every 5 minutes to mark ready orders "not collected". `014_safe_orders.sql` adds a second job that cancels pickup orders nobody paid for. You can see both on the Cron page in the Supabase dashboard.

For a quick start, turn off **Authentication > Sign In / Providers > Email > Confirm email**, so you can log in without opening an email. Turn it back on before real shops use the app (see below).

### Telegram alerts

1. In Telegram, talk to **@BotFather**, send `/newbot`, and copy the token into `TELEGRAM_BOT_TOKEN`.
2. Restart `npm run dev`.
3. On the dashboard, under **Telegram alerts**, open "Send alerts to me" or "Send alerts to a staff group", press Start in Telegram, then tap **I pressed Start, check now**.

Don't set a webhook on the bot: the dashboard reads new chats with Telegram's `getUpdates`, which stops working while a webhook is set.

## Put it online (Vercel)

1. On vercel.com, import the GitHub repository (free Hobby plan).
2. Add the same keys from `.env.local` under **Project Settings > Environment Variables**.
3. Deploy. Every merge to `main` deploys again by itself.
4. In Supabase, **Authentication > URL Configuration**: set **Site URL** to your Vercel address.

## Before real shops use it

- [ ] Turn **Confirm email** back on in Supabase.
- [ ] Set **Site URL** in Supabase and `NEXT_PUBLIC_SITE_URL` in Vercel to the real address, then print the table QR codes from that address.
- [ ] Check each shop has uploaded its KHQR and tested one order end to end (order, Telegram alert, paid, ready, done).
- [ ] Make sure no key is in the code or in a commit (`git log -p | grep -i key` is a quick check).
- [ ] Remember the free plan limits: a Supabase free project pauses after a week with no use.

## Documentation

- [docs/product.md](docs/product.md): what TamChet does, version 1 features, and what is saved for later
- [docs/architecture.md](docs/architecture.md): how the app is built, the tech choices and why, and rules that keep it easy to grow
- [docs/data-flow.md](docs/data-flow.md): how an order moves through the system, and the key logic (price, queue number, status)
- [docs/database.md](docs/database.md): the tables and what each field means
- [supabase/](supabase/): the SQL files, run in the order above

## Work plan

The v1 work is tracked as GitHub Issues under the **v1** milestone.
