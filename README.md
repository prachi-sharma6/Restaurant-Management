# DineFlow

A restaurant platform that will connect guests, the kitchen and waiters around one live order.

**Status:** in development. The foundation and database are ready; restaurant features are not built yet.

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

Open <http://localhost:5173>. The API runs on port 4000. If you change `API_PORT` in `api/.env`,
update the proxy in `web/vite.config.ts` too.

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

## Decisions so far

- **Separate web and API apps:** each can be tested and deployed on its own.
- **One address in development:** Vite forwards `/api` requests, so the API doesn't need to accept requests from other sites.
- **Settings checked at startup:** the API stops with a clear message if a setting is invalid.
- **Prices are whole paise:** ₹249.00 is stored as `24900`, which avoids rounding errors.
- **Tests use real PostgreSQL:** they run the real migrations in a separate `_test` database.
- **Secrets stay out of Git:** only `.env.example` files are committed.

## Roadmap

- [x] Project setup
- [x] Database and sample data
- [ ] Staff login and restaurant data separation
- [ ] QR ordering with live kitchen and waiter screens
- [ ] Table reservations
- [ ] AI menu assistant
