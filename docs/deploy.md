# Put the demo online

This puts the [public demo](../README.md#public-demo) online for free, with the app on
[Render](https://render.com) and the database on [Neon](https://neon.com). Limits were checked in
December 2026 and can change.

**Why not Render's own free database?** It expires 30 days after it is created, and an account can have
only one. A portfolio link should last longer. Neon's free database has no such end date.

## 1. Create the database

1. Sign in at [console.neon.tech](https://console.neon.tech).
2. Create a new project:
   - **Name:** `dineflow`
   - **Postgres version:** 17
   - **Region:** AWS Asia Pacific (Singapore)
3. Click **Connect**, then turn **Connection pooling** off. Setting up the tables needs a direct
   connection.
4. Copy the connection string. It starts with `postgresql://`, and must **not** contain `-pooler`.

The connection string contains a password. Paste it only into Render in the next part, never into a chat,
a file in this project or a screenshot.

## 2. Create the app

1. Sign in at [dashboard.render.com](https://dashboard.render.com).
2. Click **New**, then **Blueprint**.
3. Click **Connect** next to the `Restaurant-Management` repository. If it isn't listed, give Render
   access to that one repository.
4. Enter any Blueprint name and keep the branch `main`. Render finds [`render.yaml`](../render.yaml) by
   itself.
5. Paste the connection string from Neon as the value of `DATABASE_URL`.
6. Check that the list shows one web service on the **Free** plan and nothing else.
7. Click **Deploy Blueprint**.

The first build takes several minutes. The app creates its tables and sample data when it starts. It is
ready when the service shows **Live**.

## 3. Check it

The address is at the top of the service's page and ends in `.onrender.com`.

1. Open the address. You should see **Try the demo** and a banner with the next reset time.
2. Click **Order as a guest** and send an order.
3. Go back to the first tab and click **Kitchen**. Your order should be there.
4. Do the same on a phone using mobile data.
5. Check the visitor limits, as described below.

### Check the visitor limits

Sign-in and booking limits count per visitor, so the app must see each visitor's own address. That
depends on `TRUST_PROXY`, the number of proxies in front of it. Render doesn't document the number; `3`
comes from [another developer's test](https://community.render.com/t/what-number-of-proxies-sit-in-front-of-an-express-app-deployed-on-render/35981).

In PowerShell, replace the address and run this twice. It pretends to come from a different address each
time:

```powershell
curl.exe -si https://YOUR-ADDRESS.onrender.com/api/demo/sign-in -H "Content-Type: application/json" -H "X-Forwarded-For: 9.9.9.$(Get-Random -Maximum 255)" -d '{\"role\":\"WAITER\"}' | Select-String ratelimit
```

`r=` is how many tries are left.

- **It goes down each time:** visitors can't fake their address. Now run it once from another network,
  such as a phone's hotspot. It should start near 59 again. If it continues counting down instead,
  everyone is counted as one visitor: raise `TRUST_PROXY` by 1.
- **It stays at 59:** the fake address was believed. Lower `TRUST_PROXY` by 1.

Change the number in `render.yaml` and push.

## 4. Turn on the optional features

The app works without these. Open the service on Render, then **Environment**, and add only the ones you
want. Keys are secrets: paste them only there.

| Feature               | Variables                                | Where they come from                                                                                                   |
| --------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| AI menu assistant     | `ANTHROPIC_API_KEY`                      | A key from the [Claude Console](https://platform.claude.com). Questions cost a little; the app stops at 100 a day.     |
| Online payment (test) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | A free [Razorpay](https://dashboard.razorpay.com) account in **Test Mode**. The app refuses to start with a live key.  |
| Booking emails        | `BREVO_API_KEY`, `EMAIL_FROM`            | A free [Brevo](https://www.brevo.com) account. `EMAIL_FROM` is a sender you confirmed there. At most 100 emails a day. |

Render sets the app's own address for links by itself. Elsewhere, set `PUBLIC_URL`.

## Good to know

- **The first visit can be slow.** Render stops a free app after 15 minutes without visitors, and starting
  it again takes about a minute. Open the link yourself shortly before an interview.
- **Don't use a service that keeps the app awake.** It would use up Neon's free 100 compute hours a month,
  and Render's 750 free hours are shared by all free apps in an account.
- **Updates go online by themselves**, after all checks on GitHub have passed.
- **The data is only for the demo.** It is reset every hour and every time the app starts.

## If something goes wrong

Open the service on Render and look at **Logs**.

| Message                                       | What to do                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `Needs a PostgreSQL address`                  | `DATABASE_URL` is empty or incomplete. Set it under **Environment**.                       |
| `P1001` or `Can't reach database server`      | Check that the whole connection string was copied, then deploy again.                      |
| `P1000` or `password authentication failed`   | Copy the connection string from Neon again.                                                |
| `advisory lock` or a timeout during migration | The string probably contains `-pooler`. Turn **Connection pooling** off and copy it again. |
| `is not a sample restaurant`                  | This database holds real data, and demo mode would delete it. Use a new, empty database.   |
