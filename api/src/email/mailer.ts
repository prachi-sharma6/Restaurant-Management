/** A short email in plain words. */
export interface Mail {
  to: string;
  subject: string;
  lines: string[];
  link: { text: string; url: string };
}
export type SendMail = (mail: Mail) => Promise<void>;

const DAY_MS = 86_400_000;
const TIMEOUT_MS = 10_000;

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** Sends with Brevo over HTTPS, because Render's free plan blocks the ports for email. */
export function createBrevo(apiKey: string, from: string): SendMail {
  return async ({ to, subject, lines, link }) => {
    const paragraphs = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { email: from, name: 'DineFlow' },
        to: [{ email: to }],
        subject,
        htmlContent: `<html><body>${paragraphs}<p><a href="${escapeHtml(link.url)}">${escapeHtml(link.text)}</a></p></body></html>`,
        textContent: [...lines, `${link.text}: ${link.url}`].join('\n\n'),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Brevo answered ${res.status}`);
  };
}

/**
 * Sends emails in the background. A booking is already saved by then, so a problem here is
 * only logged, without the address. The limit protects strangers from a flood of emails.
 */
export function createMailer({ send, perDay }: { send?: SendMail; perDay: number }) {
  let day = 0;
  let sent = 0;
  return {
    isOn: send !== undefined,
    post(mail: Mail) {
      const now = Math.floor(Date.now() / DAY_MS);
      if (now !== day) [day, sent] = [now, 0];
      if (!send || ++sent > perDay) return;
      send(mail).catch((error: unknown) => console.error('An email failed', error));
    },
  };
}

export type Mailer = ReturnType<typeof createMailer>;
