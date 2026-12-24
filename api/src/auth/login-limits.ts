import { ipKeyGenerator, type Options, rateLimit } from 'express-rate-limit';

const MINUTES = 15;

const shared: Partial<Options> = {
  windowMs: MINUTES * 60 * 1000,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: {
      code: 'TOO_MANY_ATTEMPTS',
      message: `Too many sign-in attempts. Try again in ${MINUTES} minutes.`,
    },
  },
};

/**
 * Slows down password guessing. Failures count per account and network address together,
 * so a stranger cannot lock staff out of their own account from somewhere else.
 */
export function createLoginLimits() {
  return [
    rateLimit({ ...shared, limit: 50 }),
    rateLimit({
      ...shared,
      limit: 5,
      keyGenerator: (req) => {
        const email: unknown = req.body?.email;
        const account = typeof email === 'string' ? email.trim().toLowerCase() : '';
        return `${ipKeyGenerator(req.ip ?? '')} ${account}`;
      },
    }),
  ];
}
