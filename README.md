# DineFlow

[![Checks](https://github.com/prachi-sharma6/Restaurant-Management/actions/workflows/checks.yml/badge.svg)](https://github.com/prachi-sharma6/Restaurant-Management/actions/workflows/checks.yml)

A restaurant platform built around one live order. Guests scan a code on their table and order without
an account. The kitchen cooks it, a waiter serves it and closes the bill, and everyone's screen follows
by itself.

**[Try it live](https://dineflow-xy7a.onrender.com)**, with one click and no password. The free server sleeps when nobody uses it, so
the first visit can take about a minute.

![A guest's phone shows "Being cooked" while the same order is in the Cooking column of the kitchen's screen](docs/screenshots/live-order.webp)

**What to look at first**

- **No double bookings:** when 40 people book the same time at once, exactly the restaurant's four
  tables are given out. [How](#reservations) · [Test](api/src/reservations/reservations.test.ts)
- **No room booked twice:** the same idea covers every night of a hotel stay. [How](#rooms-and-stays) ·
  [Test](api/src/rooms/stays.test.ts)
- **No lost or doubled orders:** 1,000 orders, each sent twice, were saved exactly once.
  [How](#ordering) · [Load test](e2e/load-test.ts)
- **Restaurants can't see each other's data**, even if a new feature forgets to filter.
  [How](#restaurant-data-separation) · [Test](api/src/db/restaurant-data.test.ts)
- **Paying online can't be faked or doubled:** the payment service is asked, never the browser.
  [How](#paying-online) · [Test](api/src/payments/online.test.ts)
- **A whole evening is tested** in separate guest, kitchen, waiter and admin browsers.
  [Test](e2e/evening.spec.ts)

| Waiter                                                                                                                     | Booking a table                                                                                                      | Menu management                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/screenshots/waiter.webp" width="220" alt="The waiter's phone highlights table T4, which is ready to serve"> | <img src="docs/screenshots/reservation.webp" width="220" alt="A guest picks a date, group size and time on a phone"> | <img src="docs/screenshots/menu.webp" width="420" alt="An admin's list of dishes with prices and on-sale switches"> |

The people and restaurants in the pictures are made up.

## How it works

```mermaid
flowchart LR
  guest["Guest's phone<br/>no account"]
  staff["Kitchen, waiter<br/>and admin screens"]

  subgraph api["API: Express and TypeScript"]
    rules["Access rule<br/>table code or staff role"]
    data["Restaurant data<br/>limited to one restaurant"]
    live["Live signals"]
  end

  db[("PostgreSQL<br/>rules and locks")]

  guest --> rules
  staff --> rules
  rules --> data
  data --> db
  data -. "after a change" .-> live
  live -. "something changed" .-> guest
  live -. "something changed" .-> staff
```

One order, from the phone to the kitchen:

```mermaid
sequenceDiagram
  participant G as Guest's phone
  participant A as API
  participant D as PostgreSQL
  participant K as Kitchen screen
  G->>A: Order with its own key and the total seen
  A->>D: Check dishes and prices, lock the bill, save
  D-->>A: Saved once, even if sent twice
  A-->>G: Order received
  A--)K: Signal: something changed
  K->>A: Load the orders again
  A->>D: Read this restaurant's orders only
  A-->>K: The new order
```

## Run it locally

You need Node.js 22.18 or newer and PostgreSQL 17 running on your computer.

```bash
npm install
npm run db:setup
npm run dev
```

`db:setup` asks for your PostgreSQL admin password once and does not save it. It creates a
separate `dineflow` user, a development database, a test database, `api/.env` and the sample
data. If PostgreSQL uses another address or admin name, set `PGHOST`, `PGPORT` or `PGUSER` first.

After getting new code, run `npm install` and `npm run db:setup` again. Setup then keeps your
settings and only applies what is new.

Open <http://localhost:5173>. The API runs on port 4000. If you change `API_PORT` in `api/.env`,
update the proxy in `web/vite.config.ts` too.

### Or with Docker

```bash
docker compose up --build
```

Then open <http://localhost:8080>. This runs the [public demo](#public-demo) with its own database.

### Try each role

| Role             | Email                         |
| ---------------- | ----------------------------- |
| Super admin      | `super@example.com`           |
| Restaurant admin | `admin@saffron.example.com`   |
| Waiter           | `waiter@saffron.example.com`  |
| Kitchen          | `kitchen@saffron.example.com` |

For the second restaurant, replace `saffron` with `coastal`. All sample accounts share the
`DEMO_PASSWORD` in [`sample-data.ts`](api/src/db/sample-data.ts). It is public on purpose and is
used in production only in demo mode. The page at `/status` shows whether the API and database are connected.

## Project structure

| Folder | What it contains                             |
| ------ | -------------------------------------------- |
| `web/` | React, TypeScript, Vite, Tailwind CSS        |
| `api/` | Express, TypeScript, Prisma, PostgreSQL, Zod |
| `e2e/` | Browser tests, load test and screenshots     |

## Commands

| Command               | What it does                                              |
| --------------------- | --------------------------------------------------------- |
| `npm run dev`         | Starts the web app and API together                       |
| `npm run db:seed`     | Adds any missing sample data; never changes existing data |
| `npm run db:studio`   | Opens a page for browsing the database                    |
| `npm test`            | Runs all tests                                            |
| `npm run check`       | Runs formatting, lint, type, test and build checks        |
| `npm run format`      | Formats the code                                          |
| `npm run e2e`         | Runs the browser tests                                    |
| `npm run load-test`   | Measures ordering under load                              |
| `npm run screenshots` | Takes the pictures in this file again                     |

## Database design

```mermaid
erDiagram
  RESTAURANT ||--o{ USER : employs
  RESTAURANT ||--o{ CATEGORY : has
  RESTAURANT ||--o{ MENU_ITEM : sells
  RESTAURANT ||--o{ DINING_TABLE : has
  CATEGORY ||--o{ MENU_ITEM : groups
  DINING_TABLE ||--o{ BILL : opens
  ROOM ||--o{ BILL : "opens through a stay"
  BILL ||--|{ ORDER : collects
  BILL ||--o{ ONLINE_PAYMENT : "is paid by"
  BILL ||--o| REVIEW : "is rated in"
  STAY ||--o| REVIEW : "is rated in"
  ORDER ||--|{ ORDER_ITEM : lists
  DINING_TABLE ||--o{ RESERVATION : "is booked by"
  RESERVATION ||--o{ RESERVATION_SLOT : claims
  RESTAURANT ||--o{ ROOM_TYPE : offers
  ROOM_TYPE ||--o{ ROOM : has
  ROOM ||--o{ STAY : "is booked by"
  STAY ||--|{ STAY_NIGHT : claims
  RESTAURANT ||--o| BILLING_SETTINGS : "prints on bills"
  RESTAURANT ||--o{ BILL_COUNTER : "numbers bills with"
```

PostgreSQL enforces the important rules itself, so they hold even if the application has a bug:

- A dish can only use a category from its own restaurant.
- Prices cannot be negative, and tables have 1 to 50 seats.
- Table labels, category names and dish names cannot repeat within one restaurant.
- Every staff member belongs to a restaurant, except super admins, who never do.
- A table has at most one open bill, and each of its half hours can be reserved only once.
- A paid bill must add up: dishes, less the discount, plus CGST, SGST and rounding, is the total. Its
  number is unique in the restaurant's financial year.
- A room can be booked only once for each night, and a stay is 1 to 30 nights long.
- A bill belongs to a table or to a hotel stay, never both, and has at most one open payment page.
- Every review belongs to exactly one bill or stay, and each can be reviewed once.
- A restaurant that still has data cannot be deleted.

## Sign-in and roles

- **Passwords** are stored as salted scrypt hashes.
- **Sessions** last 12 hours. The browser holds a random token in a cookie that page scripts
  cannot read; the database holds only its hash.
- **Changes apply at once.** The person is read from the database on every request, so signing
  out, turning off an account or changing a role takes effect immediately.
- **Guessing is limited** to 5 failures per account and address in 15 minutes, and every failure
  gives the same message. Counts are kept in memory, so several API servers would need a shared store.
- **Roles are checked by the API**, not only by the pages. The restaurant always comes from the
  signed-in account, never from the browser.

## Restaurant data separation

Several restaurants share one database, so staff must never reach another restaurant's data.

- **One way in.** Staff routes are not given the database. They get
  [`forRestaurant`](api/src/db/restaurant-data.ts), which limits every query to the signed-in
  person's restaurant. A feature that forgets to filter is still safe.
- **Refuses what it does not know.** Unknown operations, writes through relations and moving a row to
  another restaurant are errors.
- **No hints.** Another restaurant's id behaves exactly like an id that does not exist.
- **No unprotected routes.** The API does not start if a route has no access rule.

[The tests](api/src/db/restaurant-data.test.ts) try to read, change, delete and add data using the
other restaurant's real ids, on every table, and then confirm that nothing changed.

## Menu management

Restaurant admins add, edit and delete categories and dishes, mark dishes as sold out, and upload
photos.

- **Photos are never stored as uploaded.** The API decodes each file, shrinks it to at most 1000
  pixels and saves a new WebP image. This blocks files that only pretend to be photos and removes
  hidden details such as GPS location.
- **Photos live in PostgreSQL**, because they are small and are deleted together with their dish. A
  large service would move them to file storage.
- **[The tests](api/src/menu/menu.test.ts) attack every menu address** with another restaurant's real
  ids, and as a waiter, the kitchen and a visitor.

## Table and staff management

- **Admins manage waiters and kitchen staff only.** Admin accounts can't be changed here, so nobody
  can lock themselves out or give themselves more rights.
- **Turning an account off or changing its password signs the person out everywhere.** Both happen in
  one database step, so an old session can't be left behind, even if someone is signing in with the
  old password at that moment.
- An email can belong to only one account on the whole platform, so adding staff can reveal that an
  email is already in use. Sending invitations by email would avoid this.

## A restaurant's own page

At `/r/saffron-court`, people at home see a restaurant's menu, what guests order most, its rooms and how
ordering works, and go on to book a table or a room.

- **Only what a restaurant shows the public.** Bookings, orders, staff and table codes are never sent.
- **Most ordered comes from real sales:** at least 5 sold on paid bills in the last 30 days, and not sold out.
- **Every dish has a picture.** Until a restaurant uploads a photo, a drawing is chosen from the dish's
  name, so "Paneer Biryani" shows rice and "Palak Paneer" shows a green curry.

## Ordering

A guest scans the code on their table, orders without an account and follows the order. The kitchen
cooks it, a waiter serves it, takes the payment and closes the bill. To try it, sign in as the
restaurant admin, open Tables, then Print QR codes, then Open as a guest. Use a second browser for
the kitchen.

- **One order is saved once.** The guest's browser gives each order a key, so a retry after a lost
  connection, or six identical requests at once, still make one order.
- **An order can't slip onto a bill that is being paid.** Ordering and paying both lock the bill
  first. The order either gets on before the payment is refused, or starts a new bill.
- **Prices come from the database.** The guest sends the total they saw. If a price changed, they are
  asked to check it. Names and prices are copied, so old bills never change.
- **Live updates carry no data.** Server-sent events only say that something changed, and the page
  loads it again through the normal checked routes. Pages also check every 30 seconds, and keep the
  last orders on screen if the connection drops.
- **A table code is the guest's key.** It is random, shows only that table's open bill, limits how
  often a table can order, and can be replaced if someone shares it.

- **Search and help are one tap away.** Guests find a dish by typing a few letters. Call a waiter lights
  up their table on the waiter's screen, with the minutes they have waited, until a waiter answers.

Not included: splitting a bill. Live
signals stay inside one API process, so several servers would need PostgreSQL `LISTEN/NOTIFY`.

[The tests](api/src/orders/orders.test.ts) cover a whole evening at one table, simultaneous orders and
payments, and access by other tables, roles and restaurants.

### Orders that staff take

Waiters and admins can also take an order at the table. They type a few letters, such as `dm` for Dal
Makhani, press Enter, and the dish is added. The order goes through the same checks as a guest's and joins
the same bill.

### Room service

Hotel rooms have a code too. Guests scan it, enter the last 4 digits of the phone number they booked with,
and order to the room. Guests can also open the menu from their booking page.

- **The code on the wall is not enough.** It never says who is staying. After 5 wrong tries the room is
  locked to that address for 15 minutes.
- **It works only during the stay**, from the day of arrival to the day of leaving, so the last guest can't
  order for the next one. Each stay has its own bills.

[The tests](api/src/rooms/room-service.test.ts) include two guests who leave and arrive on the same day.

### The menu assistant

Guests write what they feel like, such as "something spicy under ₹300", and get dishes from the real menu.

- **It can't invent a dish or a price.** Claude only picks numbers from a list. The API turns them into
  dishes, and prices come from the database.
- **It works without AI.** With no key, no answer in time or no questions left for the day, the words are
  matched with the menu instead, and the page says which one answered.
- **It never promises that food is safe.** Questions about allergies always send the guest to a waiter.

### Paying online

Guests can pay on Razorpay's own page, so card and UPI details never reach this app. Only test keys are
accepted: no real money can move.

- **The browser is never believed.** After a payment, the API asks Razorpay whether the money arrived. It
  also looks by itself, in case a guest closes the page.
- **One bill, one payment page.** Everyone at the table gets the same link, and the database allows only one
  open at a time. A waiter who takes cash ends the link first, or is told that the guests have just paid.
- **Ordering more is fine.** If the total grew, the bill stays open and the next link asks only for the rest.

[The tests](api/src/payments/online.test.ts) use a pretend payment service. Not included: refunds, and
Razorpay's webhooks, which would matter if the server restarts while a guest is paying.

### Reviews

After paying, or during a hotel stay, guests can give 1 to 5 stars and a comment.

- **Only real guests can write one,** once for each bill or stay. There is no account: the order's own secret
  key proves the visit.
- **A restaurant can hide rude words but not the stars,** so it can't improve its own average.

## GST bills and reports

Admins enter their GSTIN and rate under Billing. Every bill then shows CGST and SGST, and prints as a tax
invoice on a receipt printer or normal paper. Reports show sales by day or month, best sellers, a GST
summary and how guests paid, with a file for Excel.

- **Bill numbers have no gaps.** GST needs numbers in order, such as `2026-27/0042`, starting again each
  April. The number is taken in the same transaction that closes the bill, so a payment that fails gives
  it back, and tables that pay at the same moment wait for each other.
- **Money is counted in whole paise.** The discount comes off before tax, and the total is rounded to a
  rupee with the difference shown. The database refuses a paid bill that does not add up.
- **A receipt never changes.** The seller's details, rate and amounts are copied onto the bill when it is
  paid, so new settings only affect new bills.
- **Waiters have a discount limit,** which the admin sets, and every discount needs a reason. An admin can
  give more, and the waiter's and guest's screens follow at once.
- **The Excel file is safe to open.** Text that looks like a formula is made harmless, and the file is sent
  in pieces, so a whole year fits.

[The tests](api/src/billing/billing.test.ts) check the sums for thousands of amounts, payments and discounts
at the same moment, and access by other roles and restaurants.

Not included: refunds and credit notes for a paid bill, GST on room bookings, and filing returns. The rates
should be checked with an accountant before real use.

## Reservations

Guests book at `/book/saffron-court` without an account. They pick a date, group size and time, and get
a private page where they can cancel. Admins see every booking live, and waiters see today's on each
table.

- **Two people can never get the same table.** A visit claims three half hours of a table, and a unique
  rule in PostgreSQL allows each half hour to be claimed once. The code first looks for a free table,
  but that is only a guess: if someone else is faster, the database refuses and the code tries the next
  table.
- **Why not an exclusion constraint?** It is the usual PostgreSQL answer, but needs the `btree_gist`
  extension, which some computers and hosts don't allow. Fixed half hours need only a unique rule.
- **The smallest table that fits is used**, so large tables stay free for large groups.
- **All times are Indian time**, wherever the server or the guest's phone is.

[The tests](api/src/reservations/reservations.test.ts) let 40 people book the same time at the same
moment. Exactly four get the restaurant's four tables.

### Booking emails

With a [Brevo](https://www.brevo.com) key, guests can leave an email and get a confirmation with their private
link. The address is used once and never stored. The email holds nothing the visitor typed, so strangers can't
use it to send their own words, and a failed email never undoes a booking.

Not included: opening hours per restaurant (all take bookings from 12:00 to 21:00), reminders,
and checking that a phone number is real. Bookings are limited to 10 an hour from one internet address.

## Rooms and stays

Some restaurants also have rooms. At `/stays`, travellers choose dates and guests, compare the free rooms
of every place, filter and sort them, and book without an account. They get a private page where they
can cancel until the day before they arrive. The search is part of the address, so it can be shared.

- **Two guests can never get the same room.** A stay claims each of its nights, and a unique rule in
  PostgreSQL allows each night of a room to be claimed once. A guest can arrive on the day another leaves.
- **Guests pay what they saw.** The page sends the total it showed, and the API refuses if the price has
  changed. A booked stay keeps its price.
- **Friday and Saturday nights can cost more.** The total adds up night by night, and the page shows both
  prices.
- **Search reads across restaurants, and nothing else public does.** It returns only what a place
  advertises, never a booking or a guest.
- **Admins see two weeks at a time** for every room, and new bookings appear by themselves. A room that
  someone has booked can't be deleted.

[The tests](api/src/rooms/stays.test.ts) let 40 people book the same nights at the same moment. Exactly
three get the three rooms.

Not included: paying for the room online, prices that change by season, and photos of rooms.

## Public demo

With `DEMO_MODE=true`, visitors open any role with one click, and all data is reset every hour.

- **A reset can't delete real data.** It refuses to run, and the API refuses to start, if the database
  holds any restaurant that isn't a sample one. Never turn it on for a restaurant you use: everything
  except the sample data is deleted.
- **A reset is all or nothing**, and doesn't end a visit: people stay signed in, and the sample tables
  and rooms keep their QR codes.
- **Strangers share it**, so photo uploads are off, the demo accounts can't be changed, and every page
  asks visitors not to enter real details.
- **Real dish photos** can be added as files in [`api/sample-photos`](api/sample-photos/README.md). Dishes
  without one keep their drawing.
- **Outside demo mode the one-click sign-in doesn't exist.** The address isn't there at all.

To put it online for free, follow [the deployment guide](docs/deploy.md). It uses
[`render.yaml`](render.yaml). `TRUST_PROXY` is the number of proxies in front of the app, and the guide
shows how to check it.

## Testing

| What                                               | How                                                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| API and database rules                             | Vitest and Supertest against a real PostgreSQL, one schema per test worker                |
| Pages                                              | Vitest and Testing Library                                                                |
| Whole evening across four devices                  | [Playwright](e2e/evening.spec.ts) with separate guest, kitchen, waiter and admin browsers |
| Accessibility (WCAG 2.2 AA rules) and phone layout | [axe on every page](e2e/pages.spec.ts), at phone and desktop size                         |
| Load                                               | [A script](e2e/load-test.ts) that also checks the saved data                              |

Automatic checks can't find every accessibility problem. GitHub Actions runs everything except the
load test on each push, and also builds and starts the Docker version.

**Load test:** 100 tables placed 1,000 orders, 50 requests at a time, with every order sent twice. All
1,000 were saved exactly once. Placing an order took 145 to 180 ms (median) and 212 to 250 ms (95th
percentile), at 235 to 292 requests per second. A waiting page heard about a new order within 10 ms.
This was measured in two runs on a laptop (Intel i5-1235U) that ran the test, the API and PostgreSQL
together, so a hosted server will differ.

## Decisions so far

- **Separate web and API apps:** each can be tested and deployed on its own.
- **One address in development:** Vite forwards `/api` requests, so the API doesn't need to accept requests from other sites.
- **Settings checked at startup:** the API stops with a clear message if a setting is invalid.
- **Prices are whole paise:** ₹249.00 is stored as `24900`, which avoids rounding errors.
- **Tests use real PostgreSQL:** they run the real migrations in a separate `_test` database.
- **Server sessions instead of JWTs:** a session can be ended immediately, which matters on shared restaurant devices.
- **Secrets stay out of Git:** only `.env.example` files are committed.

## Roadmap

- [x] Project setup
- [x] Database and sample data
- [x] Staff sign-in and roles
- [x] Restaurant data separation
- [x] Menu management with photos
- [x] Table and staff management
- [x] QR ordering with live kitchen and waiter screens
- [x] Browser tests, automatic checks, Docker and a load test
- [x] Table reservations
- [x] Demo mode with one-click sign-in and hourly reset
- [x] [Public demo online](https://dineflow-xy7a.onrender.com)
- [x] Room search, booking and management
- [x] GST bills, discounts, receipts and sales reports
- [x] Restaurant pages, dish search, most ordered dishes and calling a waiter
- [x] Room service, AI menu assistant, online payment in test mode, booking emails, reviews and weekend prices
