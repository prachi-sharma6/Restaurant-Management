# DineFlow

A restaurant platform that will connect guests, the kitchen and waiters around one live order.

**Status:** in development. Staff can sign in and admins can manage their menu, tables and staff; ordering is not built yet.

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

### Try each role

| Role             | Email                         |
| ---------------- | ----------------------------- |
| Super admin      | `super@example.com`           |
| Restaurant admin | `admin@saffron.example.com`   |
| Waiter           | `waiter@saffron.example.com`  |
| Kitchen          | `kitchen@saffron.example.com` |

For the second restaurant, replace `saffron` with `coastal`. All sample accounts share the
`DEMO_PASSWORD` in [`sample-data.ts`](api/src/db/sample-data.ts). It is public on purpose and is
never set in production. The page at `/status` shows whether the API and database are connected.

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
- [ ] QR ordering with live kitchen and waiter screens
- [ ] Table reservations
- [ ] AI menu assistant
