# Data flow: how an order moves

## The order, step by step

1. **Customer scans a QR code.** It opens `/s/{slug}?table=N`.
   - With `table=N`, the order is **dine-in** at table N.
   - With no table, the order is **pickup**.
   - The page loads the shop's menu from Supabase.
2. **Customer builds a drink.** Each choice changes the cup picture and the price **on the phone only**. Nothing is saved yet.
3. **Customer checks out.** The phone sends only the **menu item id and the chosen option ids** (and quantity, order type, table or pickup time, phone number). It **never sends a price**, because a price from the phone could be changed by anyone.
4. **Server runs `createOrder`:**
   - checks the shop is open;
   - checks every option belongs to this shop and this menu item, and is available;
   - checks the option group rules (see below);
   - **recalculates the price from the database**;
   - gives the next queue number for today;
   - saves the order with status `new` and payment `unpaid`.
5. **The shop is told.** A Telegram message is sent, and the order appears on the shop's order screen through Supabase realtime.
6. **Payment.** The customer pays with KHQR or at the counter. Staff tap **paid**. A pickup order can only move to `making` after it is paid.
7. **Making and ready.** Staff tap `making`, then `ready`. Each change is pushed live to the customer's status page.
8. **Done.** When the customer collects the drink, staff tap the queue number as `done`.
9. **Not collected.** A timed job marks ready orders that pass the hold time as `not_collected`.
10. **Today's sales** = the sum of all **paid** orders today.

## Key logic

### Price

```
total = (base_price + sum of chosen options' extra_price) x quantity
```

- All prices are **whole numbers in the smallest unit**: US cents (USD) or riel (KHR). No decimals, so no rounding errors. Example: $2.50 is stored as `250`.

### Option group rules

Each option group has `min_select` and `max_select`:

| Group | min_select | max_select | Meaning |
| --- | --- | --- | --- |
| Size | 1 | 1 | must choose exactly one |
| Sugar | 1 | 1 | must choose exactly one |
| Toppings | 0 | 3 | choose none, or up to three |

The server **rejects** an order that breaks these rules, even if the page allowed it.

### Order snapshot

An order saves a **copy of the option names and prices** at the time of ordering. If the shop changes a price tomorrow, old orders and old sales totals stay correct.

### Queue number

- One counter per shop per day, using Cambodia time (`Asia/Phnom_Penh`).
- It starts at 1 each day.
- The number is taken with an **atomic increment** in the database, so two customers ordering at the same second never get the same number.

### Status rules

```
new -> making -> ready -> done
                 ready -> not_collected
any open status -> cancelled (with a reason)
```

- An **unpaid pickup** order cannot move to `making`.
- Set-time pickup orders appear for making about 10 minutes before their time.

### Hold-time job

Runs every 5 minutes. Any order that has been `ready` longer than the shop's `hold_minutes` (default 30) becomes `not_collected`.

### Busy level and wait time

```
wait (minutes) = orders ahead x shop's avg_minutes_per_item
```

"Orders ahead" counts open orders (new or making) before this one.
