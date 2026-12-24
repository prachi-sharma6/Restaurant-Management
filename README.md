# DineFlow

[![Checks](https://github.com/prachi-sharma6/Restaurant-Management/actions/workflows/checks.yml/badge.svg)](https://github.com/prachi-sharma6/Restaurant-Management/actions/workflows/checks.yml)

A restaurant platform that will connect guests, the kitchen and waiters around one live order.

**Status:** in development. Guests order from a QR code, the kitchen and waiters follow live, and waiters close the bill. Guests can also book a table.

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

Then open <http://localhost:8080>. This starts its own database with the sample data.

### Try each role

| Role             | Email                         |
| ---------------- | ----------------------------- |
| Super admin      | `super@example.com`           |
| Restaurant admin | `admin@saffron.example.com`   |
| Waiter           | `waiter@saffron.example.com`  |
| Kitchen          | `kitchen@saffron.example.com` |

For the second restaurant, replace `saffron` with `coastal`. All sample accounts share the
`DEMO_PASSWORD` in [`sample-data.ts`](api/src/db/sample-data.ts). It is public on purpose and is
set in production only if `DEMO_ACCOUNTS` is turned on, as it is for the Docker demo. The page at `/status` shows whether the API and database are connected.

## Project structure

| Folder | What it contains                             |
| ------ | -------------------------------------------- |
| `web/` | React, TypeScript, Vite, Tailwind CSS        |
| `api/` | Express, TypeScript, Prisma, PostgreSQL, Zod |

## Commands

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Starts the web app and API together                       |
| `npm run db:seed`   | Adds any missing sample data; never changes existing data |
| `npm run db:studio` | Opens a page for browsing the database                    |
| `npm test`          | Runs all tests                                            |
| `npm run check`     | Runs formatting, lint, type, test and build checks        |
| `npm run format`    | Formats the code                                          |
| `npm run e2e`       | Runs the browser tests                                    |
| `npm run load-test` | Measures ordering under load                              |

## Database design

```mermaid
erDiagram
  RESTAURANT ||--o{ USER : employs
  RESTAURANT ||--o{ CATEGORY : has
  RESTAURANT ||--o{ MENU_ITEM : sells
  RESTAURANT ||--o{ DINING_TABLE : has
  CATEGORY ||--o{ MENU_ITEM : groups
```

PostgreSQL enforces the important rules itself, so they hold even if the application has a bug:

- A dish can only use a category from its own restaurant.
- Prices cannot be negative, and tables have 1 to 50 seats.
- Table labels, category names and dish names cannot repeat within one restaurant.
- Every staff member belongs to a restaurant, except super admins, who never do.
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

Not included: taxes, splitting a bill and online payment. The waiter records how guests paid. Live
signals stay inside one API process, so several servers would need PostgreSQL `LISTEN/NOTIFY`.

[The tests](api/src/orders/orders.test.ts) cover a whole evening at one table, simultaneous orders and
payments, and access by other tables, roles and restaurants.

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

Not included: opening hours per restaurant (all take bookings from 12:00 to 21:00), messages to guests,
and checking that a phone number is real. Bookings are limited to 10 an hour from one internet address.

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
- [ ] AI menu assistant
