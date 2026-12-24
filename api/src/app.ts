import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  // Express marks bad input, such as malformed JSON, with a 4xx status.
  const status = typeof error?.status === 'number' ? error.status : 500;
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

interface AppDependencies {
  isDatabaseReady: () => Promise<boolean>;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({ isDatabaseReady }: AppDependencies) {
  const app = express();

  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', async (_req, res) => {
    const databaseReady = await isDatabaseReady();
    res
      .status(databaseReady ? 200 : 503)
      .set('Cache-Control', 'no-store')
      .json({ api: 'connected', database: databaseReady ? 'connected' : 'offline' });
  });

  app.use((_req, res) => {
    res
      .status(404)
      .json({ error: { code: 'NOT_FOUND', message: 'This address does not exist.' } });
  });

  app.use(handleError);

  return app;
}
