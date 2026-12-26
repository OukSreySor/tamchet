# Product: what TamChet does

## The problem

Small shops in Cambodia (bubble tea, coffee, snacks) take many orders through Facebook Messenger and Telegram. Customers ask "how much with extra pearls?", send voice notes, and change their mind. Orders get mixed up, and staff spend a lot of time chatting instead of making drinks.

Delivery apps (Grab, foodpanda, WowNow and others) take a cut of every order and own the customer relationship.

## The idea

TamChet gives each shop its own order page. A customer opens it from a QR code or a Facebook link, builds the drink they want, sees it and the price change live, and pays. The shop receives a clear, complete order.

- **For the customer:** no app to install, no account, no chat. Pick, see, pay.
- **For the shop:** clear orders, no per-order fee, and the customers stay theirs.

TamChet is **not** a delivery marketplace.

## First category: bubble tea and drinks

Drinks have many small choices (size, sugar, ice, toppings), which is exactly where chat orders go wrong. Later, the same system can work for other kinds of shops (see "Later" below).

## Version 1 features

Version 1 is **pickup and dine-in only**. No delivery yet.

### Customer side (web link, no app, no login)

1. **Shop page and menu:** opened by a QR code (at the counter or on a table) or a Facebook link.
2. **Drink builder:** choose size, sugar level, ice level and toppings. A picture of the cup changes with each choice, and the price updates live.
3. **Order type:**
   - **Dine-in:** the table QR code fills in the table number.
   - **Pickup:** now, or at a set time.
4. **Pay:** after ordering, save or scan the shop's own KHQR and pay the exact amount shown, or pay at the counter.
5. **Queue number and live status:** the customer sees their number and the status change live: new, making, ready, done.
6. **Busy level:** how many orders are waiting and a rough wait time.

### Shop side

1. **Sign-up:** shop name, shop link and currency. Logo and automatic opening hours come later. An open/closed switch on the dashboard and order screen stops new orders.
2. **Menu manager:** add drinks, option groups (like "Size" or "Toppings") and the price of each option.
3. **Live order screen:** new orders appear by themselves. Staff tap to move an order along (paid, making, ready, done).
4. **Telegram alert:** a message to the shop's Telegram for every new order.
5. **Today's sales:** the total of paid orders today, split by cash and KHQR.
6. **Table QR codes:** add tables, then download or print a QR for each table and one for pickup.
7. **Khmer or English** on every shop page, and for the Telegram alerts.

## Rules for no-shows (pickup)

- A pickup order only starts being made **after it is paid**.
- If a ready order is not collected within the hold time (default 30 minutes), it is marked **not collected**.
- The customer's phone number is remembered, so the shop can see repeat no-shows.
- A set-time order starts about 10 minutes before the chosen time.
- "Collected" means a staff member taps the queue number as **done**.

## Payment in version 1

The page shows the shop's own KHQR code. The customer pays with their bank app, and staff tap **paid** when they see the money arrive.

Payment is built as a separate module, so automatic confirmation from bank services (ABA PayWay, Bakong) can be added later without changing the rest of the app.

## The cup animation

The cup picture is made of stacked picture layers: cup, tea, ice, toppings, lid. Each choice changes one layer: toppings and ice drop in, sugar rises, the cup grows with the size. Pearls, jelly, pudding and beans sink to the bottom; foam, cream and crumbs stay on top. The topping's name decides which. It is drawn with SVG and moved with CSS. No 3D.

Labels point at each part of the cup and show the current choice. Tapping a label opens that question, so customers can check the drink before ordering. `src/lib/cup.ts` decides what the picture shows, and other screens can use it too.

Version 1 uses a drawn cup in the shop's colours with its logo, plus the shop's real menu photos.

## Later (not in version 1)

These are good ideas, kept for after version 1:

- Delivery
- Table booking
- "Sold out" switch for drinks and toppings
- Promotions with limits, and rules like buy 2 get 1
- No silent swaps: staff mark an item out of stock on an order, and the customer chooses a swap or a refund
- "My usual" and customer accounts
- Label printer stickers for cups
- Order limit per 15 minutes, so the shop isn't flooded
- Other shop types: nails (time-slot booking) and clothes (made-to-order)
- Reports
- Automatic KHQR payment confirmation through ABA PayWay or Bakong
- Real photo layers with background removal (for example with rembg), and maybe 3D much later
- A mobile app
- Moving to our own server
