import { existsSync } from 'node:fs';
import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);

/** Hosting services pass on a setting that was left empty as empty text. */
const optional = z
  .string()
  .trim()
  .transform((text) => text || undefined)
  .optional();

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: port.optional(),
    PORT: port.optional(),
    /** The built web app. Set it to serve the pages and the API from one address. */
    WEB_ROOT: z.string().min(1).optional(),
    /** How many proxies stand in front, so sign-in limits see real visitor addresses. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Runs a public demo: one-click sign-in, and all data is reset every hour. */
    DEMO_MODE: z.stringbool().default(false),
    /** Lets Claude answer in the menu assistant. Without it, plain words are matched. */
    ANTHROPIC_API_KEY: optional,
    /** Online payment. Only test keys are accepted, so no real money can ever move. */
    RAZORPAY_KEY_ID: optional.refine((key) => !key || key.startsWith('rzp_test_'), {
      error: 'Needs a test key, which starts with rzp_test_',
    }),
    RAZORPAY_KEY_SECRET: optional,
    /** Emails after booking. The sender must be confirmed at Brevo first. */
    BREVO_API_KEY: optional,
    EMAIL_FROM: optional.pipe(z.email().optional()),
    /** Where visitors open the app. Render sets its own. */
    PUBLIC_URL: optional.pipe(z.url({ protocol: /^https?$/ }).optional()),
    RENDER_EXTERNAL_URL: optional,
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'Needs a PostgreSQL address. For local development, run: npm run db:setup',
    }),
  })
  .refine((env) => Boolean(env.RAZORPAY_KEY_ID) === Boolean(env.RAZORPAY_KEY_SECRET), {
    path: ['RAZORPAY_KEY_SECRET'],
    error: 'Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither',
  })
  .refine((env) => Boolean(env.BREVO_API_KEY) === Boolean(env.EMAIL_FROM), {
    path: ['EMAIL_FROM'],
    error: 'Set both BREVO_API_KEY and EMAIL_FROM, or neither',
  })
  .transform((env) => ({
    isProduction: env.NODE_ENV === 'production',
    // Hosting services set PORT. In development it may belong to the web app, so ignore it.
    port: env.API_PORT ?? (env.NODE_ENV === 'production' ? env.PORT : undefined) ?? 4000,
    databaseUrl: env.DATABASE_URL,
    webRoot: env.WEB_ROOT,
    trustProxy: env.TRUST_PROXY,
    isDemo: env.DEMO_MODE,
    anthropicKey: env.ANTHROPIC_API_KEY,
    razorpay:
      env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
        ? { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET }
        : undefined,
    brevo:
      env.BREVO_API_KEY && env.EMAIL_FROM
        ? { apiKey: env.BREVO_API_KEY, from: env.EMAIL_FROM }
        : undefined,
    publicUrl: (env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL)?.replace(/\/+$/, ''),
    demoPasswords: env.DEMO_MODE || env.NODE_ENV !== 'production',
  }));

export function readConfig(env: NodeJS.ProcessEnv) {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Stop at startup with a readable reason instead of failing later on a request.
    throw new Error(`Invalid environment settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export function loadConfig() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  return readConfig(process.env);
}
