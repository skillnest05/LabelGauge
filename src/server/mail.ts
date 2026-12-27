export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type SendMail = (mail: Mail) => Promise<void>;

/**
 * Sends plain text through Brevo, which is free for 300 emails a day and needs no domain of our own.
 * `undefined` without its settings. Accounts then work with recovery codes alone.
 */
export function mailerFrom(
  { BREVO_API_KEY: key, MAIL_FROM: from }: Partial<Record<string, string>>,
  request: typeof fetch = fetch,
): SendMail | undefined {
  if (!key || !from) return undefined;
  return async ({ to, subject, text }) => {
    const response = await request('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'LabelGauge', email: from },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`The mail service answered ${response.status}`);
  };
}

const NOT_YOU = 'If this was not you, ignore this email. Nothing changes.';

export const resetMail = (to: string, url: string): Mail => ({
  to,
  subject: 'Choose a new password for LabelGauge',
  text: `Open this link to choose a new password. It works once, for one hour.\n\n${url}\n\n${NOT_YOU}\n`,
});

export const checkMail = (to: string, url: string): Mail => ({
  to,
  subject: 'Confirm your email address for LabelGauge',
  text: `Open this link to confirm that this address is yours.\n\n${url}\n\n${NOT_YOU}\n`,
});
