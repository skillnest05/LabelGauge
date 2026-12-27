import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const password = 'correct horse battery';

// Two people sign up, and only a few tries are allowed in ten seconds.
test.describe.configure({ timeout: 120_000 });

async function pressUntilAllowed(page: Page, button: string, result: Locator) {
  const tooMany = page.getByText('Too many tries.');
  await expect(async () => {
    await press(page, button);
    await expect(result.or(tooMany)).toBeVisible();
    await expect(result).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 60_000, intervals: [11_000] });
}

async function expectAccessible(page: Page) {
  // The title arrives a moment after the page.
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

/** Word and Excel files are ZIP files, which begin with "PK". */
async function expectFile(page: Page, click: () => Promise<void>, name: RegExp, start = 'PK') {
  const waiting = page.waitForEvent('download');
  await click();
  const file = await waiting;
  expect(file.suggestedFilename()).toMatch(name);
  expect((await readFile(await file.path())).subarray(0, start.length).toString()).toBe(start);
}

async function checkListing(page: Page) {
  await page.goto('/check');
  await page
    .getByLabel('Text of the product page')
    .fill(
      'Nirjal Floor Cleaner\nManufacturer: Nirjal Hygiene Products Pvt. Ltd., 22 GIDC Estate, Vatva, Ahmedabad, Gujarat 382445\nNet Quantity: 975 ml',
    );
  await press(page, 'Read the listing');
  await press(page, 'Continue to details');
  await page
    .getByRole('region', { name: 'MRP', exact: true })
    .getByText('Not on the listing')
    .click();
  await press(page, 'Check the listing');
  await expect(heading(page)).toHaveText('1 problem on this listing');
}

test('a team records an inspection with a photo, decides on it and takes the reports', async ({
  page,
  browser,
}, { project }) => {
  const emailOf = (who: string) => `${who}-${project.name}-${Date.now()}@example.com`;

  // The supervisor starts a team and invites an inspector.
  await page.goto('/team');
  await expect(heading(page)).toHaveText('Sign in to see inspections');
  await press(page, 'I am new here');
  await page.getByLabel('Email').fill(emailOf('boss'));
  await page.getByLabel('Password').fill(password);
  const teamName = page.getByLabel('Name of the team or office');
  await pressUntilAllowed(page, 'Create account', teamName);
  await teamName.fill('Pune district office');
  await page.getByLabel('Your name').fill('Meera Joshi');
  await expectAccessible(page);
  await press(page, 'Create the team');
  await press(page, 'Create an invite link');
  const invite = await page.getByLabel(/^Invite link/).inputValue();
  // The page has refreshed itself once the list is there.
  await expect(page.getByRole('list', { name: 'Invites that were not used yet' })).toBeVisible();
  await expectAccessible(page);

  // The inspector joins from the link, in their own browser.
  const own = await (await browser.newContext()).newPage();
  await own.goto(invite);
  await expect(heading(own)).toHaveText('Sign in to join the team');
  await press(own, 'I am new here');
  await own.getByLabel('Email').fill(emailOf('asha'));
  await own.getByLabel('Password').fill(password);
  await pressUntilAllowed(own, 'Create account', own.getByLabel('Your name'));
  await expect(heading(own)).toContainText('Pune district office');
  await own.getByLabel('Your name').fill('Asha Kulkarni');
  await expectAccessible(own);
  await press(own, 'Join the team');
  await expect(own.getByText('Nothing recorded yet.')).toBeVisible();
  await expectAccessible(own);

  // An inspection with a photo.
  await checkListing(own);
  await own.getByText('An inspection for my team').click();
  await own.getByLabel('Product', { exact: true }).fill('Floor cleaner 975 ml');
  await expect(own.getByLabel('Maker or brand')).toHaveValue('Nirjal Hygiene Products Pvt. Ltd.');
  await own.getByLabel('Barcode number').fill('8901234567894');
  await press(own, 'Record the inspection');
  await expect(own.getByText('This is not a barcode number.')).toBeVisible();
  await own.getByLabel('Barcode number').fill('8 901234 567890');
  await own.getByLabel('Website or app').fill('onlinebazaar.example');
  await own.getByLabel('Notes').fill('Seen on the first page of results.');
  await own.getByLabel('Photos to add').setInputFiles('tests/photo/pack.jpg');
  await expect(own.getByRole('img', { name: 'Chosen photo 1' })).toBeVisible();
  await expectAccessible(own);
  await press(own, 'Record the inspection');
  await own.getByRole('link', { name: 'Open the inspection' }).click();
  await expect(heading(own)).toHaveText('1 problem on this listing');
  const photo = own.getByRole('img', { name: /^Photo 1/ });
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(300);
  await expect(own.getByText('You have no other inspection with this barcode.')).toBeVisible();
  // Only a supervisor decides.
  await expect(own.getByLabel('Status of the case')).toHaveCount(0);
  await own.getByLabel('Add a note').fill('The seller was told by phone.');
  await press(own, 'Save the note');
  await expect(own.getByText('The seller was told by phone.')).toBeVisible();
  await expectAccessible(own);
  const address = own.url();

  // The same product again is linked to the first one.
  await checkListing(own);
  await own.getByText('An inspection for my team').click();
  await own.getByLabel('Product', { exact: true }).fill('Floor cleaner, second visit');
  await own.getByLabel('Barcode number').fill('8901234567890');
  await press(own, 'Record the inspection');
  await own.getByRole('link', { name: 'Open the inspection' }).click();
  const same = own.getByRole('region', { name: 'Other inspections of this product' });
  await expect(same.getByText('Failed on an earlier pack too: MRP.')).toBeVisible();
  await expectAccessible(own);
  await same.getByRole('link', { name: 'Floor cleaner 975 ml' }).click();
  await expect(own).toHaveURL(address);

  // Someone outside the team sees nothing.
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(address);
  await expect(heading(stranger)).toHaveText('Sign in to see inspections');
  expect(
    (await stranger.request.get((await photo.getAttribute('src')) ?? '')).status(),
  ).toBeGreaterThanOrEqual(400);

  // The supervisor finds it, decides on it and takes the files.
  await page.goto('/inspections');
  await page.getByLabel('Product, barcode, maker, shop or place').fill('nothing like this');
  await press(page, 'Show');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await page.getByLabel('Product, barcode, maker, shop or place').fill('floor bazaar');
  await page.getByLabel('Result').selectOption('Fail');
  await press(page, 'Show');
  const found = page.getByRole('link', { name: 'Floor cleaner 975 ml' });
  await expect(found).toBeVisible();
  await expect(page).toHaveURL(/q=floor\+bazaar/);
  await expectAccessible(page);
  await expectFile(
    page,
    () => page.getByRole('link', { name: 'Download for Excel' }).click(),
    /\.xlsx$/,
  );
  await found.click();
  await page.getByLabel('Status of the case').selectOption('Notice sent');
  await page.getByLabel(/number of the notice/).fill('Notice 12');
  await press(page, 'Change the status');
  await expect(page.getByText('Notice 12')).toBeVisible();
  await expectFile(
    page,
    () => page.getByRole('link', { name: 'Download for Word' }).click(),
    /\.docx$/,
  );
  await expectFile(page, () => press(page, 'Download PDF'), /\.pdf$/, '%PDF-');

  await page.goto('/dashboard');
  await expect(heading(page)).toHaveText('What the team found');
  const problems = page.getByRole('region', { name: 'Most common problems' });
  await expect(problems.getByRole('link', { name: 'MRP' })).toBeVisible();
  await expectAccessible(page);
  await problems.getByRole('link', { name: 'MRP' }).click();
  await expect(page.getByRole('link', { name: 'Floor cleaner 975 ml' })).toBeVisible();

  // Taking someone out keeps their work, and takes away their view of it.
  await page.goto('/team');
  await press(page, 'Remove Asha Kulkarni');
  await press(page, 'Yes, remove');
  await expect(page.getByText('Asha Kulkarni')).toHaveCount(0);
  await own.goto(address);
  await expect(heading(own)).not.toHaveText('1 problem on this listing');
  await page.goto(address);
  await expect(heading(page)).toHaveText('1 problem on this listing');
});
