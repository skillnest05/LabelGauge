import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Tells the page what a phone tells it after installing, and waits for the offline copy. */
async function installApp(page: Page, site = '') {
  await page.goto(`${site}/install`);
  await page.waitForLoadState('load');
  await page.evaluate(async () => {
    const isControlled = new Promise((done) =>
      navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }),
    );
    // The page listens as soon as React has started, so it is told until it answers.
    while (!(await navigator.serviceWorker.getRegistration())) {
      window.dispatchEvent(new Event('appinstalled'));
      await new Promise((done) => setTimeout(done, 100));
    }
    await isControlled;
  });
}

/** Every address that the installed app has kept. */
const keptAddresses = (page: Page) =>
  page.evaluate(async () => {
    const kept: string[] = [];
    for (const name of await caches.keys()) {
      for (const { url } of await (await caches.open(name)).keys()) {
        kept.push(new URL(url).pathname);
      }
    }
    return kept;
  });

test('has all that a phone needs to install it', async ({ request, page }) => {
  await page.goto('/');
  const address = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(address ?? '')).json();
  expect(manifest).toMatchObject({
    name: 'LabelGauge',
    start_url: '/check',
    display: 'standalone',
  });
  for (const { src, sizes } of [...manifest.icons, ...manifest.screenshots]) {
    const picture = await request.get(src);
    expect(picture.headers()['content-type'], src).toBe('image/png');
    // The size of a PNG is written at a fixed place in the file.
    const file = await picture.body();
    expect(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, src).toBe(sizes);
  }
  for (const { url } of manifest.shortcuts) expect((await request.get(url)).status()).toBe(200);
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveCount(1);
});

test('the install button asks the browser, or points to the steps', async ({ page }) => {
  await page.goto('/install');
  const message = page.locator('.install-message');
  await expect(async () => {
    await press(page, 'Install the app');
    await expect(message).toContainText('Follow the steps', { timeout: 500 });
  }).toPass();
  await page.evaluate(() => {
    const prompt = async () => ({ outcome: 'accepted' });
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt }));
  });
  await press(page, 'Install the app');
  await expect(message).toContainText('adding LabelGauge');
});

test('the website alone keeps no offline copy', async ({ page }) => {
  await page.goto('/check');
  await press(page, 'Try the sample label');
  await expect(heading(page)).toHaveText('Tell us about the pack');
  expect(await page.evaluate(async () => (await caches.keys()).length)).toBe(0);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration())).toBeUndefined();
});

test('the installed app checks a label without internet', async ({ page, context }) => {
  test.slow();
  await installApp(page);
  await context.setOffline(true);

  await page.goto('/check?from=icon');
  await press(page, 'Try the sample label');
  const size = page.getByRole('group', { name: /real printed size/ });
  await size.getByText('Yes').click();
  await page.getByLabel('First packing date').fill('2026-12-01');
  await press(page, 'Continue to details');
  await press(page, 'Check the label');
  await expect(heading(page)).toHaveText('3 problems to fix before you print');
  await page.getByLabel('Name for this check').fill('Made without internet');
  await press(page, 'Save the check');
  await expect(page.getByText('There is no connection.')).toBeVisible();

  // Moving around by links works too, and so do the calculators.
  await page.getByRole('link', { name: 'Unit price calculator' }).click();
  await expect(heading(page)).toContainText(/unit/i);
  await page.goto('/rules/mrp');
  await expect(heading(page)).toBeVisible();

  await page.goto('/saved');
  await expect(heading(page)).toHaveText('This page needs internet');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
  await page.getByRole('link', { name: 'Check a label' }).last().click();
  await expect(heading(page)).toHaveText('What do you want to check?');
});

test('the installed app reads photos without internet after the first time', async ({
  page,
  context,
}, { project }) => {
  test.skip(project.name === 'phone', 'The same reader, and one run takes long enough');
  test.setTimeout(150_000);
  await installApp(page);
  const readPhoto = async () => {
    await page.goto('/check');
    await page.getByLabel('Photos of the pack').setInputFiles('tests/photo/pack.jpg');
    await press(page, 'Read the photo');
  };
  await readPhoto();
  await expect(heading(page)).toHaveText('Tell us about the pack', { timeout: 60_000 });
  // The largest file is kept a moment after it is used.
  await expect.poll(() => keptAddresses(page)).toContain('/reader/read.bin');

  await context.setOffline(true);
  await readPhoto();
  await expect(heading(page)).toHaveText('Tell us about the pack', { timeout: 60_000 });
});

test('never keeps anything about a person', async ({ page }) => {
  await installApp(page);
  for (const path of ['/saved', '/inspections', '/dashboard', '/team', '/join/abcdef']) {
    await page.goto(path);
    // These send a visitor on to the sign-in page, some of them a moment later.
    await page.waitForURL(/\/sign-in/);
  }
  for (const path of ['/r/abcdefghijklmnopqrstuv', '/check']) await page.goto(path);
  await page.evaluate(() =>
    Promise.all(['/api/checks', '/api/inspections/export', '/api/photos/a'].map((p) => fetch(p))),
  );
  const kept = await keptAddresses(page);
  expect(kept).toContain('/check');
  expect(
    kept.filter((path) =>
      /^\/(api|saved|sign-in|r|inspections|dashboard|team|join)(\/|$)/.test(path),
    ),
  ).toEqual([]);
});

test('offers a new version, and starts it when asked', async ({ page, baseURL }) => {
  // Browsers look for a new version in a way that tests cannot change, so this stands in between.
  let version = '';
  const newer = createServer(async ({ url = '' }, answer) => {
    const response = await fetch(new URL(url, baseURL));
    let body = Buffer.from(await response.arrayBuffer());
    if (url === '/offline-files.js') {
      body = Buffer.from(body.toString().replace('"version":"', `$&${version}`));
    }
    const type = response.headers.get('content-type') ?? '';
    answer.writeHead(response.status, { 'content-type': type }).end(body);
  });
  await new Promise<void>((done) => newer.listen(0, 'localhost', done));
  const site = `http://localhost:${(newer.address() as AddressInfo).port}`;
  try {
    await installApp(page, site);
    const notice = page.getByText('A new version is ready.');
    const versions = () => page.evaluate(() => caches.keys());
    await expect(notice).toHaveCount(0);

    version = 'next-';
    await page.goto(`${site}/check`);
    await expect(notice).toBeVisible({ timeout: 20_000 });
    // Until then, the version that is open keeps all its files.
    expect((await versions()).length).toBe(2);
    await press(page, 'Update now');
    await expect(notice).toHaveCount(0);
    await expect.poll(versions).toEqual([expect.stringContaining('app-next-')]);
  } finally {
    newer.closeAllConnections();
    newer.close();
  }
});

test('no key or password is in anything a browser can load', async ({ request }) => {
  const list = await (await request.get('/offline-files.js')).text();
  const { pages, files } = JSON.parse(list.slice(list.indexOf('{'), list.lastIndexOf('}') + 1));
  const paths = [...pages, ...files, '/sw.js', '/offline-files.js', '/manifest.webmanifest'];
  expect(paths.length).toBeGreaterThan(50);
  const secret = /MONGODB_URI|BETTER_AUTH_SECRET|mongodb(\+srv)?:\/\//;
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(secret.test(await response.text()), path).toBe(false);
  }
  for (const path of ['/.env', '/.env.local', '/.env.example']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
