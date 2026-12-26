import { join, resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler, type Express } from 'express';
import helmet from 'helmet';
import { type Assistant, createAssistant } from './assistant/assistant.js';
import { createSessionCookie } from './auth/cookie.js';
import { allowAnyone, createRoleGuard } from './auth/guards.js';
import { createAuthRoutes } from './auth/routes.js';
import { createBillingRoutes } from './billing/routes.js';
import { createReportRoutes } from './billing/report-routes.js';
import { type Database, isDatabaseReady } from './db/client.js';
import { createDemoLimits, createDemoRoutes } from './demo/routes.js';
import { createMailer, type Mailer } from './email/mailer.js';
import { requireAccessRules } from './http/access-rules.js';
import { HttpError } from './http/errors.js';
import { createLive, type Live } from './live/live.js';
import { createMenuRoutes } from './menu/routes.js';
import { createGuestRoutes } from './orders/guest-routes.js';
import { createOrderRoutes } from './orders/staff-routes.js';
import { createOnlinePayments } from './payments/online.js';
import type { PaymentProvider } from './payments/razorpay.js';
import { createReviewRoutes } from './reviews/reviews.js';
import { createBookingRoutes } from './reservations/guest-routes.js';
import { createReservationRoutes } from './reservations/staff-routes.js';
import { createStayRoutes } from './rooms/guest-routes.js';
import { createRoomServiceRoutes } from './rooms/service-routes.js';
import { createHotelRoutes } from './rooms/staff-routes.js';
import { createStaffRoutes } from './staff/routes.js';
import { createTableRoutes } from './tables/routes.js';
import { createPlatformRoutes } from './workspaces/platform-routes.js';
import { createRestaurantRoutes } from './workspaces/restaurant-routes.js';

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    const { status, code, message } = error;
    res.status(status).json({ error: { code, message } });
    return;
  }

  // Express marks bad input, such as malformed JSON, with a 4xx status.
  const status = typeof error?.status === 'number' ? error.status : 500;
  if (status === 413) {
    res
      .status(413)
      .json({ error: { code: 'TOO_LARGE', message: 'This file is too large.' } });
    return;
  }
  if (status >= 400 && status < 500) {
    res
      .status(status)
      .json({ error: { code: 'BAD_REQUEST', message: 'The request is invalid.' } });
    return;
  }

  console.error(error);
  res
    .status(500)
    .json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
};

/** Serves the built pages. The web app handles its own addresses, such as /kitchen. */
function serveWebApp(app: Express, webRoot: string) {
  // File names in assets change with their content, so browsers can keep them.
  app.use(
    '/assets',
    express.static(join(webRoot, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  app.use(express.static(webRoot));
  app.use((req, res, next) => {
    const isPage = req.method === 'GET' && req.accepts('html');
    if (!isPage || req.path.startsWith('/api') || req.path.startsWith('/assets')) next();
    else res.sendFile(join(webRoot, 'index.html'));
  });
}

interface AppOptions {
  db: Database;
  /** Send the session cookie over HTTPS only. Always on in production. */
  secureCookies: boolean;
  /** Folder of the built web app, if this server should also serve the pages. */
  webRoot?: string;
  trustProxy?: number;
  /** Adds one-click sign-in and the limits of the public demo. */
  isDemo?: boolean;
  live?: Live;
  assistant?: Assistant;
  paymentProvider?: PaymentProvider;
  mailer?: Mailer;
  /** Where visitors open the app, for links in emails and after a payment. */
  publicUrl?: string;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({
  db,
  secureCookies,
  webRoot,
  trustProxy = 0,
  isDemo = false,
  live = createLive(),
  assistant = createAssistant({ perDay: 0 }),
  paymentProvider,
  mailer = createMailer({ perDay: 0 }),
  publicUrl = 'http://localhost:4000',
}: AppOptions) {
  const app = express();
  const cookie = createSessionCookie({ secure: secureCookies });
  const allow = createRoleGuard(db, cookie);
  const online = createOnlinePayments({ provider: paymentProvider, live, publicUrl });
  const mail = { mailer, publicUrl };

  app.set('trust proxy', trustProxy);
  app.use(helmet());
  // Answers depend on who is asking, so browsers must not keep copies.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', allowAnyone, async (_req, res) => {
    const databaseReady = await isDatabaseReady(db);
    res
      .status(databaseReady ? 200 : 503)
      .json({ api: 'connected', database: databaseReady ? 'connected' : 'offline' });
  });

  app.use('/api/auth', createAuthRoutes(db, cookie));
  app.use('/api/demo', createDemoRoutes(db, cookie, isDemo));
  if (isDemo) app.use('/api', createDemoLimits(db));
  app.use('/api/menu', createMenuRoutes(allow, live));
  app.use('/api/guest', createGuestRoutes(db, live, assistant, online));
  app.use('/api/booking', createBookingRoutes(db, live, mail));
  app.use('/api/stays', createStayRoutes(db, live, mail));
  app.use('/api/room', createRoomServiceRoutes(db));
  app.use('/api/hotel', createHotelRoutes(allow, live));
  app.use('/api/reservations', createReservationRoutes(allow, live));
  app.use('/api', createOrderRoutes(allow, live, online));
  app.use('/api', createBillingRoutes(allow, live));
  app.use('/api/reports', createReportRoutes(allow));
  app.use('/api/reviews', createReviewRoutes(allow));
  app.use('/api/tables', createTableRoutes(allow));
  app.use('/api/staff', createStaffRoutes(allow));
  app.use(
    '/api/workspaces',
    createPlatformRoutes(db, allow),
    createRestaurantRoutes(allow),
  );

  if (webRoot) serveWebApp(app, resolve(webRoot));

  app.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'This address does not exist.');
  });

  app.use(handleError);

  requireAccessRules(app);

  return app;
}
