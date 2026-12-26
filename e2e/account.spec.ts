import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const password = 'correct horse battery';

// Waiting to sign in again takes a while.
test.describe.configure({ timeout: 90_000 });

/** Only a few tries are allowed in ten seconds, and the tests for both screen sizes share them. */
async function pressUntilAllowed(page: Page, button: string, result: Locator) {
  const tooMany = page.getByText('Too many tries.');
  await expect(async () => {
    await press(page, button);
    await expect(result.or(tooMany)).toBeVisible();
    await expect(result).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 40_000, intervals: [11_000] });
}

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/LabelGauge/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([]);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

async function checkSample(page: Page) {
  await page.goto('/check');
  await press(page, 'Try the sample label');
  await page
    .getByRole('group', { name: /real printed size/ })
    .getByText('Yes')
    .click();
  await page.getByLabel('First packing date').fill('2026-12-01');
  await press(page, 'Continue to details');
  await press(page, 'Check the label');
  await expect(heading(page)).toHaveText('3 problems to fix before you print');
}

test('saves a check, shares it with someone else, and deletes everything', async ({
  page,
  browser,
}, { project }) => {
  const email = `${project.name}-${Date.now()}@example.com`;
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/checks')) sent.push(request.postData() ?? '');
  });

  // Signing in must not lose the check on screen.
  await checkSample(page);
  await page.getByLabel('Name for this check').fill('Vashmo <b>500 g</b>');
  await press(page, 'Save the check');
  await press(page, 'I am new here');
  await page.getByLabel('Email').last().fill(email);
  await page.getByLabel('Password').fill('short');
  await press(page, 'Create account');
  await expect(page.getByText('Use a password of at least 10 characters.')).toBeVisible();
  await page.getByLabel('Password').fill(password);
  await expectAccessible(page);
  await pressUntilAllowed(page, 'Create account', page.getByText('Saved.'));
  expect(sent.join()).not.toContain('%PDF');

  await page.getByRole('link', { name: 'Open the saved check' }).click();
  await expect(heading(page)).toHaveText('3 problems to fix before you print');
  await expect(page.getByText('Vashmo <b>500 g</b>, saved on')).toBeVisible();
  await press(page, 'Create a link');
  const address = await page.getByLabel(/^New link/).inputValue();
  await expect(page.getByRole('list', { name: 'Links that work now' })).toBeVisible();
  await expectAccessible(page);

  // Someone else, in their own browser.
  const other = await (await browser.newContext()).newPage();
  const answer = await other.goto(address);
  expect(answer?.headers()['referrer-policy']).toBe('no-referrer');
  await expect(heading(other)).toHaveText('3 problems to fix before you print');
  await expect(other.getByText(/measured on the device of the person/)).toBeVisible();
  expect(await other.content()).not.toMatch(new RegExp(`${email}|Residency Road|1800 000`));
  await expectAccessible(other);
  await other.goto(page.url());
  await expect(heading(other)).toHaveText('Sign in to see saved checks');
  await expectAccessible(other);

  await press(page, 'Turn off');
  await expect(page.getByRole('list', { name: 'Links that work now' })).toBeHidden();
  expect((await other.goto(address))?.status()).toBe(404);
  await expect(heading(other)).toHaveText('There is nothing here');

  await press(page, 'Delete');
  await press(page, 'Yes, delete it');
  await expect(heading(page)).toHaveText('Saved checks');
  await expect(page.getByText('Nothing saved yet.')).toBeVisible();
  await expectAccessible(page);

  await page.getByText('Delete your account').click();
  await page.getByLabel('Your password').fill(password);
  await press(page, 'Delete my account and checks');
  await expect(heading(page)).toHaveText('Sign in to see saved checks');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await pressUntilAllowed(page, 'Sign in', page.getByText(/invalid email or password/i));
});

test('signs in and out', async ({ page }, { project }) => {
  const email = `again-${project.name}-${Date.now()}@example.com`;
  await page.goto('/saved');
  await press(page, 'I am new here');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  const saved = page.getByRole('heading', { level: 1, name: 'Saved checks', exact: true });
  await pressUntilAllowed(page, 'Create account', saved);
  await press(page, 'Sign out');
  await expect(heading(page)).toHaveText('Sign in to see saved checks');
  await page.goto('/saved');
  await expect(heading(page)).toHaveText('Sign in to see saved checks');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await pressUntilAllowed(page, 'Sign in', saved);
});
