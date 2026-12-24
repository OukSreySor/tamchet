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

## Run it on your computer

You need Node.js 20 or newer.

```bash
git clone https://github.com/OukSreySor/tamchet.git
cd tamchet
npm install
npm run dev
```

Then open http://localhost:3000.

### Secret keys

Keys (Supabase, Telegram) go in a file called `.env.local` in the project folder. That file is ignored by git, so it is never pushed. **Never put a key in the code**, because this repository is public.

```bash
# .env.local (example, fill in your own values)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
TELEGRAM_BOT_TOKEN=
```

On Vercel, add the same keys under Project Settings > Environment Variables.

## Documentation

- [docs/product.md](docs/product.md): what TamChet does, version 1 features, and what is saved for later
- [docs/architecture.md](docs/architecture.md): how the app is built, the tech choices and why, and rules that keep it easy to grow
- [docs/data-flow.md](docs/data-flow.md): how an order moves through the system, and the key logic (price, queue number, status)
- [docs/database.md](docs/database.md): the tables and what each field means
- [supabase/schema.sql](supabase/schema.sql): the SQL for the tables created so far

## Work plan

The v1 work is tracked as GitHub Issues under the **v1** milestone.
