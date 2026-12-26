# Data flow: how an order moves

## The order, step by step

1. **Customer scans a QR code.** It opens `/s/{slug}?table=N`.
   - With `table=N`, the order is **dine-in** at table N.
   - With no table, the order is **pickup**.
   - The page loads the shop's menu from Supabase.
2. **Customer builds a drink.** Each choice changes the cup picture and the price **on the phone only**. Nothing is saved yet.
3. **Customer checks out.** The phone sends only the **menu item id and the chosen option ids** (and quantity, order type, table or pickup time, phone number, and a random request id). The phone number is optional at a table. It **never sends a price**, because a price from the phone could be changed by anyone.
4. **The database function `place_order` runs** (one step: if any check fails, nothing is saved):
   - if this request id was saved before (weak signal, second tap), gives back that same order;
   - checks the shop is open;
   - refuses it if this phone has 3 open unpaid orders, or this table has 10;
   - checks every option belongs to this shop and this menu item, and is available;
   - checks the option group rules (see below);
   - **recalculates the price from the database**;
   - gives the next queue number for today;
   - saves the order with status `new` and payment `unpaid`, plus a first guess of when it will be ready.
5. **The shop is told.** A Telegram message is sent (in the language the owner picked), and the order appears on the shop's order screen through Supabase realtime. If Telegram has a short problem, the message is tried up to 3 times. The order screen also keeps unfinished orders from the last 24 hours, marked "Yesterday" after midnight.
6. **Payment.** The customer pays with KHQR or at the counter. The KHQR and the exact amount show only on the order status page, after the order is saved, so nobody pays without an order. The customer can save the QR picture and open it in their bank app. Staff tap how it was really paid, **KHQR** or **Cash**. Unpaid pickup orders wait under "Waiting for payment" and are cancelled after 3 hours. A pickup order can only move to `making` after it is paid.
7. **Making and ready.** Staff tap `making`, then `ready`. Each change is pushed live to the customer's status page (Supabase realtime broadcast to the topic `order:{id}`).
8. **Done.** When the customer collects the drink, staff tap the queue number as `done`.
9. **Not collected.** A timed job marks ready orders that pass the hold time as `not_collected`.
10. **Today's sales** = the sum of all **paid** orders today (Cambodia date), leaving out cancelled orders. Paid orders nobody collected count, because the shop kept the money. A paid order that is cancelled shows "Refund needed" until staff tap **Refunded**.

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
done -> ready            (undo a mistaken "handed over")
not_collected -> done    (the customer came late after all)
```

The database itself checks every step (`check_order_change`), so a wrong tap or an old screen can't break an order.

- An **unpaid pickup** order cannot move to `making`.
- Set-time pickup orders appear for making about 10 minutes before their time.

### Hold-time job

Runs every 5 minutes. Any order that has been `ready` longer than the shop's `hold_minutes` (default 30) becomes `not_collected`.

### Busy level and wait time

```
wait (minutes) = (drinks ahead + your drinks) x shop's avg_minutes_per_item
```

"Drinks ahead" counts drinks in open orders (new or making) from the last 24 hours that are due now. Unpaid pickup orders don't count, and get their first guess when they are paid. Drinks, not orders, because an order of 5 drinks takes longer than an order of 1. If an order passes its first guess by 2 minutes, the customer sees "Taking a bit longer than usual".
