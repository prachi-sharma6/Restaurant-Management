# DineFlow

A restaurant platform that will connect guests, the kitchen and waiters around one live order.

**Status:** in development. The project foundation is ready; restaurant features are not built yet.

## Run it locally

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The API runs on port 4000.

The default settings work without extra setup. To change the API's settings, copy
`api/.env.example` to `api/.env`. If you change `API_PORT`, update the proxy in
`web/vite.config.ts` too.

## Project structure

| Folder | What it contains                      |
| ------ | ------------------------------------- |
| `web/` | React, TypeScript, Vite, Tailwind CSS |
| `api/` | Express, TypeScript, Zod              |

## Commands

| Command          | What it does                                       |
| ---------------- | -------------------------------------------------- |
| `npm run dev`    | Starts the web app and API together                |
| `npm test`       | Runs all tests                                     |
| `npm run check`  | Runs formatting, lint, type, test and build checks |
| `npm run format` | Formats the code                                   |

## Decisions so far

- **Separate web and API apps:** each can be tested and deployed on its own.
- **One address in development:** Vite forwards `/api` requests, so the API doesn't need to accept requests from other sites.
- **Settings checked at startup:** the API stops with a clear message if a setting is invalid.
- **Secrets stay out of Git:** only `.env.example` files are committed.

## Roadmap

- [x] Project setup
- [ ] Database, staff login and restaurant data separation
- [ ] QR ordering with live kitchen and waiter screens
- [ ] Table reservations
- [ ] AI menu assistant
