import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccountApi, type AccountApi } from '../../src/server/account-api';
import { createAuth, memoryAuthDatabase } from '../../src/server/auth';
import { mailerFrom, type Mail } from '../../src/server/mail';
import { memoryStore, type Store } from '../../src/server/store';

const SITE = 'http://localhost:3000';
const EMAIL = 'a@example.com';
const OLD = 'correct horse battery';
const NEW = 'a different long password';

let store: Store;
let auth: ReturnType<typeof createAuth>;
let api: AccountApi;
let sent: Mail[];

const start = (sendMail?: (mail: Mail) => Promise<void>) => {
  store = memoryStore();
  auth = createAuth({
    database: memoryAuthDatabase(),
    secret: 'a secret that is only used in tests',
    siteUrl: SITE,
    limitRequests: false,
    onDeleteUser: (userId) => store.deleteUser(userId),
    sendMail,
  });
  api = createAccountApi({ auth, store, secret: 'only for tests' });
};
beforeEach(() => {
  sent = [];
  start();
});

const request = (path: string, body: unknown, headers: HeadersInit = {}) =>
  new Request(`${SITE}${path}`, {
    method: 'POST',
    headers: {
      host: 'localhost:3000',
      origin: SITE,
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
const authed = (path: string, body: object) => auth.handler(request(`/api/auth/${path}`, body));
const signIn = async (password: string) =>
  (await authed('sign-in/email', { email: EMAIL, password })).status;
async function signUp(): Promise<{ cookie: string }> {
  const response = await authed('sign-up/email', { name: 'a', email: EMAIL, password: OLD });
  expect(response.status).toBe(200);
  const cookie = response.headers.getSetCookie().map((line) => line.split(';')[0]);
  return { cookie: cookie.join('; ') };
}
const makeCode = (user: HeadersInit, password = OLD) =>
  api.createCode(request('/api/account/recovery-code', { password }, user));
const codeFor = async (user: HeadersInit) =>
  ((await (await makeCode(user)).json()) as { code: string }).code;
const reset = (code: string, changes: object = {}, headers: HeadersInit = {}) =>
  api.resetPassword(
    request('/api/account/reset', { email: EMAIL, code, password: NEW, ...changes }, headers),
  );
const errorOf = async (response: Response) =>
  ((await response.json()) as { error: { code: string } }).error.code;
const userIdOf = async (headers: HeadersInit) =>
  (await auth.api.getSession({ headers: new Headers(headers) }))?.user.id;

describe('a recovery code', () => {
  it('changes the password once, and signs everyone out', async () => {
    const user = await signUp();
    const code = await codeFor(user);
    expect(code).toMatch(/^(?:[A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
    // People write it down in their own way.
    const response = await reset(code.toLowerCase().replace(/-/g, ' '), {
      email: ' A@Example.com ',
    });
    expect(response.status).toBe(204);
    expect(await userIdOf(user)).toBeUndefined();
    expect(await signIn(OLD)).toBe(401);
    expect(await signIn(NEW)).toBe(200);
    expect(await errorOf(await reset(code))).toBe('wrong-code');
  });

  it('stops working when there is a newer one, and is never kept as it is', async () => {
    const user = await signUp();
    const keep = vi.spyOn(store, 'setRecovery');
    const [first, second] = [await codeFor(user), await codeFor(user)];
    expect(JSON.stringify(keep.mock.calls)).not.toContain(second.replace(/-/g, ''));
    expect(await errorOf(await reset(first))).toBe('wrong-code');
    expect((await reset(second)).status).toBe(204);
  });

  it('needs the password, a session and our own site', async () => {
    const user = await signUp();
    expect(await errorOf(await makeCode(user, 'guess guess guess'))).toBe('wrong-password');
    expect(await errorOf(await makeCode({}))).toBe('signed-out');
    expect(await errorOf(await makeCode({ ...user, origin: 'https://other.example' }))).toBe(
      'other-site',
    );
    const other = { origin: 'https://other.example' };
    expect(await errorOf(await reset(await codeFor(user), {}, other))).toBe('other-site');
  });

  it('says the same for an unknown address as for a wrong code', async () => {
    const code = await codeFor(await signUp());
    const unknown = await reset(code, { email: 'b@example.com' });
    const wrong = await reset('AAAAA-AAAAA-AAAAA-AAAAA');
    expect(await unknown.json()).toEqual(await wrong.json());
    expect(await errorOf(await reset(code, { password: 'short' }))).toBe('invalid');
    expect(await signIn(OLD)).toBe(200);
  });

  it('allows a visitor twenty tries in an hour', async () => {
    await signUp();
    const from = { 'x-forwarded-for': '1.2.3.4' };
    for (let i = 0; i < 20; i++)
      expect(await errorOf(await reset('A', {}, from))).toBe('wrong-code');
    expect(await errorOf(await reset('A', {}, from))).toBe('too-many');
  }, 30_000);

  it('passes on what goes wrong behind it', async () => {
    const user = await signUp();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(auth.api, 'verifyPassword').mockRejectedValue(new Error('no connection'));
    expect(await errorOf(await makeCode(user))).toBe('unavailable');
    vi.restoreAllMocks();
  });
});

it('shows people their own account', async () => {
  const user = await signUp();
  const userId = (await userIdOf(user)) ?? '';
  expect(await api.accountFor(userId)).toEqual({ email: EMAIL, isEmailChecked: false });
  await codeFor(user);
  expect(await api.accountFor(userId)).toMatchObject({ codeMadeOn: expect.any(Date) });
  expect(await api.accountFor('nobody')).toBeUndefined();
});

describe('emails', () => {
  const linkIn = (mail: Mail | undefined) => /https?:\S+/.exec(mail?.text ?? '')?.[0] ?? '';

  it('confirm an address, and give a link for a new password', async () => {
    start(async (mail) => void sent.push(mail));
    const user = await signUp();
    expect(sent).toMatchObject([{ to: EMAIL, subject: expect.stringContaining('Confirm') }]);
    await auth.handler(new Request(linkIn(sent[0])));
    const userId = (await userIdOf(user)) ?? '';
    expect(await api.accountFor(userId)).toMatchObject({ isEmailChecked: true });

    await authed('request-password-reset', { email: EMAIL, redirectTo: '/reset' });
    await authed('request-password-reset', { email: 'b@example.com', redirectTo: '/reset' });
    expect(sent).toHaveLength(2);
    const opened = await auth.handler(new Request(linkIn(sent[1])));
    const to = new URL(opened.headers.get('location') ?? '', SITE);
    expect(to.pathname).toBe('/reset');
    const token = to.searchParams.get('token');
    expect((await authed('reset-password', { token, newPassword: NEW })).status).toBe(200);
    expect(await userIdOf(user)).toBeUndefined();
    expect(await signIn(NEW)).toBe(200);
    expect((await authed('reset-password', { token, newPassword: OLD })).status).toBe(400);
  });

  it('do not stop anyone from signing up when they fail', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    start(() => Promise.reject(new Error('mail is down')));
    await signUp();
    expect(log).toHaveBeenCalledWith('LabelGauge mail', expect.any(Error));
    log.mockRestore();
  });

  it('go through the mail service only when it is set up', async () => {
    const mail = { to: EMAIL, subject: 'Hello', text: 'Hi' };
    const settings = { BREVO_API_KEY: 'not a real key', MAIL_FROM: 'site@example.com' };
    expect(mailerFrom({})).toBeUndefined();
    expect(mailerFrom({ MAIL_FROM: 'site@example.com' })).toBeUndefined();
    const service = vi.fn<typeof fetch>(async () => new Response('{}'));
    await mailerFrom(settings, service)?.(mail);
    const [, init] = service.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      sender: { email: 'site@example.com' },
      to: [{ email: EMAIL }],
      textContent: 'Hi',
    });
    const broken = async () => new Response('no', { status: 401 });
    await expect(mailerFrom(settings, broken as typeof fetch)?.(mail)).rejects.toThrow('401');
  });
});
