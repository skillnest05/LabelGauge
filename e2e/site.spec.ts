import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** The build decides the site's address, so the tests compare what comes after it. */
const pathOf = (address: string) => new URL(address).pathname;

test('every public page is findable, complete and accessible', async ({ page, request }) => {
  // Visits every page, so it gets three times as long as other tests.
  test.slow();
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, address]) =>
    pathOf(address ?? ''),
  );
  expect(paths.length).toBeGreaterThanOrEqual(18);
  const titles = new Set<string>();
  const linked = new Set<string>();
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  for (const path of paths) {
    expect((await page.goto(path))?.status(), path).toBe(200);
    titles.add(await page.title());
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // Fonts found later make the browser lay out the whole page a second time.
    await expect(page.locator('link[rel=preload][as=font]')).toHaveCount(1);
    const { canonical, robots, description, picture, data, links, extra } = await page.evaluate(
      () => {
        const meta = (name: string) =>
          document
            .querySelector(`meta[name="${name}"], meta[property="${name}"]`)
            ?.getAttribute('content');
        return {
          canonical: document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href,
          robots: meta('robots'),
          description: meta('description'),
          picture: meta('og:image'),
          data: [...document.querySelectorAll('script[type="application/ld+json"]')].map(
            (script) => script.textContent,
          ),
          links: [...document.links].map(({ href }) => href),
          extra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      },
    );
    expect(pathOf(canonical ?? '')).toBe(path);
    expect(robots ?? '').not.toContain('noindex');
    expect(description?.length, path).toBeLessThanOrEqual(160);
    const image = await request.get(pathOf(picture ?? ''));
    expect(image.headers()['content-type'], path).toBe('image/png');
    for (const item of data) expect(JSON.parse(item ?? '')['@context']).toBe('https://schema.org');
    expect(extra, path).toBe(0);
    expect(links).toContain('https://skillnest-beige.vercel.app/');
    for (const link of links) {
      if (link.startsWith(new URL(page.url()).origin)) linked.add(pathOf(link));
    }
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => [path, id, nodes[0]?.html])).toEqual([]);
  }
  expect(titles.size).toBe(paths.length);
  expect(errors).toEqual([]);
  for (const link of linked) expect((await request.get(link)).status(), link).toBe(200);
});

test('the demo fails when the letters get too small', async ({ page }) => {
  await page.goto('/');
  const slider = page.getByRole('slider', { name: /resize the MRP/ });
  const verdict = page.getByRole('main').getByRole('status');
  await expect(verdict).toContainText('Pass');
  await slider.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveValue('1.4');
  await expect(verdict).toContainText('Fail The letters in the MRP are too small.');
  await page.keyboard.press('ArrowRight');
  await expect(verdict).toContainText('Needs review');
});

test('the calculators answer, and explain what they need', async ({ page }) => {
  const answer = page.getByRole('main').getByRole('status');
  await page.goto('/tools/unit-price-calculator');
  await expect(answer).toContainText('Rs 0.25 per g');
  await page.getByLabel('Net quantity').fill('1.5');
  await page.getByLabel('Unit', { exact: true }).selectOption('kg');
  await expect(answer).toContainText('Rs 83.33 per kg');
  await page.getByLabel('Net quantity').fill('0.75');
  await expect(answer).toContainText('write the net quantity as 750 g');
  await page.getByLabel('MRP in rupees').fill('free');
  await expect(answer).toContainText('Enter an MRP such as 125.50');

  await page.goto('/tools/label-text-size');
  await expect(answer).toContainText('1.5 mm tall');
  await page.getByText('Can, jar or bottle').click();
  await page.getByText('Moulded into the pack').click();
  await page.getByLabel('Distance around it in mm').fill('300');
  await expect(answer).toContainText('The main panel is 144 cm²');
  await expect(answer).toContainText('4 mm tall');
  await page.getByLabel('Height in mm').fill('0');
  await expect(answer).toContainText('Enter both sizes in mm');
});

test('keeps private pages out of search engines', async ({ request }) => {
  const invite = '/join/aaaaaaaaaaaaaaaaaaaaaa';
  const team = ['/inspections', '/dashboard', '/team', invite];
  for (const path of ['/sign-in', '/saved', '/r/aaaaaaaaaaaaaaaaaaaaaa', ...team]) {
    expect(await (await request.get(path)).text(), path).toContain('noindex');
  }
  expect(await (await request.get('/robots.txt')).text()).toMatch(/Sitemap: .+\/sitemap\.xml/);
});

test('loads a linked page before anyone presses the link', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const ahead = page.waitForRequest(/\/rules\/mrp\?/);
  await page.getByRole('link', { name: 'MRP', exact: true }).scrollIntoViewIfNeeded();
  await ahead;
});

test('has the icon that browsers ask for by name', async ({ request }) => {
  const icon = await request.get('/favicon.ico');
  expect(icon.status()).toBe(200);
  expect((await icon.body()).subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]));
});

test('the main links are one tap away on a phone, and in view on a computer', async ({
  page,
  isMobile,
}) => {
  await page.goto('/rules/mrp');
  const button = page.getByRole('button', { name: 'Menu' });
  const menu = page.getByRole('navigation', { name: 'Main' });
  const rules = menu.getByRole('link', { name: 'Rules' });
  const height = async () => (await page.getByRole('banner').boundingBox())?.height;
  if (!isMobile) {
    await expect(button).toBeHidden();
    await expect(menu.getByRole('link')).toHaveCount(4);
    await expect(rules).toHaveAttribute('aria-current', 'true');
    return;
  }
  // One row, which stays in view.
  expect(await height()).toBeLessThanOrEqual(60);
  await page.evaluate(() => scrollTo(0, 600));
  await expect(menu).toBeHidden();
  await button.tap();
  await expect(rules).toHaveAttribute('aria-current', 'true');
  for (const link of await menu.getByRole('link').all()) {
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
  await button.tap();
  await expect(menu).toBeHidden();
  await button.tap();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await button.tap();
  await menu.getByRole('link', { name: 'Check a label' }).tap();
  await expect(page).toHaveURL(/\/check$/);
  await expect(menu).toBeHidden();
  expect(await height()).toBeLessThanOrEqual(60);
});

test('a press shows at once, also when the server is slow', async ({ page, isMobile }) => {
  await page.goto('/privacy', { waitUntil: 'networkidle' });
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route(/\/saved\?.*_rsc=/, async (route) => {
    await held;
    await route.continue();
  });
  if (isMobile) await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('link', { name: 'Saved checks' }).click();
  // Either the bar or the first part of the page is there while the server still thinks.
  const bar = page.getByRole('progressbar', { name: 'Loading' });
  await expect(bar.or(page.getByText('Opening…')).first()).toBeVisible({ timeout: 1000 });
  answer();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in to see saved checks');
  await expect(bar).toHaveCount(0);
});

test('each step of a check begins with its heading in view', async ({ page }) => {
  await page.goto('/check');
  await page.getByRole('button', { name: 'Try the sample label' }).click();
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Tell us about the pack');
  await expect(heading).toBeInViewport({ ratio: 1 });
  await page.getByText('Yes', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Continue to details' }).click();
  await expect(heading).not.toHaveText('Tell us about the pack');
  await expect(heading).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});
