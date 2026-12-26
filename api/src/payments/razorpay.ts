import { z } from 'zod';

export type LinkStatus = 'PENDING' | 'PAID' | 'CLOSED';

/** A service that shows guests a payment page. Another one only needs these three steps. */
export interface PaymentProvider {
  createLink(wanted: {
    /** Our own id, unique for every link. */
    reference: string;
    amountPaise: number;
    description: string;
    returnUrl: string;
    expiresAt: Date;
  }): Promise<{ id: string; url: string }>;
  statusOf(linkId: string): Promise<LinkStatus>;
  /** Afterwards nobody can pay with this link. Fails if somebody just did. */
  cancel(linkId: string): Promise<void>;
}

const API = 'https://api.razorpay.com/v1/payment_links';
const TIMEOUT_MS = 8_000;

const linkSchema = z.object({
  id: z.string(),
  short_url: z.url({ protocol: /^https$/ }),
  status: z.string(),
  amount: z.int(),
  amount_paid: z.int(),
});

/** Razorpay's hosted payment page, so card and UPI details never reach this app. */
export function createRazorpay(keyId: string, keySecret: string): PaymentProvider {
  const authorization = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

  const call = async (path: string, json?: object) => {
    const res = await fetch(`${API}${path}`, {
      method: json ? 'POST' : 'GET',
      headers: { authorization, 'content-type': 'application/json' },
      ...(json && { body: JSON.stringify(json) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Razorpay answered ${res.status} to ${path || '/'}`);
    return linkSchema.parse(await res.json());
  };
  const pathOf = (linkId: string) => `/${encodeURIComponent(linkId)}`;

  return {
    async createLink({ reference, amountPaise, description, returnUrl, expiresAt }) {
      const link = await call('', {
        amount: amountPaise,
        currency: 'INR',
        reference_id: reference,
        description,
        callback_url: returnUrl,
        callback_method: 'get',
        expire_by: Math.floor(expiresAt.getTime() / 1000),
        reminder_enable: false,
      });
      return { id: link.id, url: link.short_url };
    },
    async statusOf(linkId) {
      const { status, amount, amount_paid } = await call(pathOf(linkId));
      if (status === 'paid' && amount_paid >= amount) return 'PAID';
      return status === 'expired' || status === 'cancelled' ? 'CLOSED' : 'PENDING';
    },
    async cancel(linkId) {
      await call(`${pathOf(linkId)}/cancel`, {});
    },
  };
}
