import { readFile, writeFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const next = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([]);
}
async function expectNoSidewaysScroll(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

/** A detail that was clearly read shows only its value until someone wants to correct it. */
async function openCard(page: Page, name: string) {
  await expect(card(page, name)).toBeVisible();
  const correct = card(page, name).getByRole('button', { name: /^Correct it/ });
  if (await correct.isVisible()) await correct.click();
}

async function openSample(page: Page) {
  await page.goto('/check');
  await next(page, 'Try the sample label');
  await expect(heading(page)).toHaveText('Tell us about the pack');
}
async function toDetails(page: Page) {
  await page
    .getByRole('group', { name: /real printed size/ })
    .getByText('Yes')
    .click();
  await page.getByLabel('First packing date').fill('2026-12-01');
  await next(page, 'Continue to details');
  await expect(heading(page)).toHaveText('Confirm the details');
}

test('checks the sample label and points to its three mistakes', async ({ page }) => {
  await openSample(page);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await expect(page.getByLabel('Height in mm')).toHaveValue('120');
  await toDetails(page);

  await expect(card(page, 'MRP').getByLabel('Price in rupees')).toHaveValue('125.00');
  await expect(card(page, 'Net quantity').getByLabel('Amount')).toHaveValue('500');
  await expect(card(page, 'Product name').getByLabel('Name on the pack')).toHaveValue(
    'Dishwash Powder',
  );
  await card(page, 'Product name').getByText('Yes', { exact: true }).click();
  await expect(page.getByText('Every detail has an answer.')).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await next(page, 'Check the label');

  await expect(heading(page)).toHaveText('3 problems to fix before you print');
  const fixes = page.getByRole('region', { name: 'Fix these before printing' });
  await expect(fixes.getByRole('heading', { level: 3 })).toHaveText([
    /Unit price/,
    /Consumer care details/,
    /Letter height: MRP/,
  ]);
  // Numbers beside the artwork and in the list show which problem is where.
  for (const number of ['1', '2', '3']) {
    await expect(page.getByText(number, { exact: true })).toHaveCount(2);
  }
  await fixes.getByRole('button', { name: 'Look closer' }).last().click();
  await expect(page.getByText(/The bar is 1.5 mm/)).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
});

test('gives a pass for a corrected value, and keeps earlier answers', async ({ page }) => {
  await openSample(page);
  await toDetails(page);
  await card(page, 'Unit sale price').getByLabel('Price in rupees').fill('0.25');
  await card(page, 'Consumer care').getByLabel('Email').fill('care@vashmo.example.in');
  await card(page, 'Product name').getByText('Yes', { exact: true }).click();
  await next(page, 'Check the label');
  await expect(heading(page)).toHaveText('1 problem to fix before you print');
  await next(page, 'Change the details');
  await expect(card(page, 'Consumer care').getByLabel('Email')).toHaveValue(
    'care@vashmo.example.in',
  );
});

test('stops at answers it cannot use, and says which', async ({ page }) => {
  await openSample(page);
  await next(page, 'Continue to details');
  await expect(page.getByText(/Answer this first/)).toBeVisible();
  await page
    .getByRole('group', { name: /real printed size/ })
    .getByText('No')
    .click();
  await expect(page.getByText(/Export the artwork at 100% size/)).toBeVisible();
  await toDetails(page);

  const price = card(page, 'MRP').getByLabel('Price in rupees');
  await price.fill('one hundred');
  await next(page, 'Check the label');
  await expect(price).toBeFocused();
  await expect(card(page, 'MRP').getByText('Enter a number above zero.')).toBeVisible();
});

test('measures a line the user points to', async ({ page }) => {
  await openSample(page);
  await toDetails(page);
  const mrp = card(page, 'MRP');
  await expect(mrp.getByText(/^Digits 1\.2/)).toBeVisible();
  await mrp.getByText('Wrong place on the artwork?').click();
  await mrp
    .getByLabel('Choose the line it is printed on')
    .selectOption({ label: 'Net Qty: 500 g' });
  await expect(mrp.getByText(/^Digits 2\.6/)).toBeVisible();
});

test('explains files it cannot read', async ({ page }, testInfo) => {
  await page.goto('/check');
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  // From a real file, because sending 26 MB through the test tool is slow.
  const add = async (name: string, content: Buffer) => {
    const path = testInfo.outputPath(name);
    await writeFile(path, content);
    await page.getByLabel('Artwork PDF').setInputFiles(path);
  };
  await add('notes.pdf', Buffer.from('just some text'));
  await expect(page.getByRole('main').getByRole('alert')).toContainText('not a PDF');
  await add('big.pdf', Buffer.alloc(26 * 1024 * 1024));
  await expect(page.getByRole('main').getByRole('alert')).toContainText('over 25 MB');
});

test('works with the keyboard alone', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no Tab key');
  const press = async (key: string, times = 1) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };
  const tabTo = async (name: string | RegExp) => {
    for (let i = 0; i < 80; i++) {
      await press('Tab');
      const text = await page.evaluate(() => {
        const element = document.activeElement as HTMLInputElement | null;
        const legend = element?.closest('fieldset')?.querySelector('legend');
        return (legend ?? element?.labels?.[0] ?? element)?.textContent ?? '';
      });
      if (typeof name === 'string' ? text === name : name.test(text)) return;
    }
    throw new Error(`Tab never reached ${name}`);
  };
  await page.goto('/check');
  await tabTo('Try the sample label');
  await press('Enter');
  await expect(heading(page)).toBeFocused();
  await tabTo(/real printed size/);
  await press('Space');
  await tabTo('Continue to details');
  await press('Enter');
  await expect(heading(page)).toHaveText('Confirm the details');
  await expect(heading(page)).toBeFocused();
  await tabTo('Check the label');
  await press('Enter');
  await expect(heading(page)).toContainText('to fix before you print');
  await expect(heading(page)).toBeFocused();
});

test('never sends the artwork anywhere', async ({ page, baseURL }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    const isOurs = new URL(request.url()).origin === baseURL;
    const hasBody = request.method() !== 'GET' || request.postDataBuffer() !== null;
    const isInside = /^(blob|data):/.test(request.url());
    if (!isInside && (!isOurs || hasBody)) sent.push(`${request.method()} ${request.url()}`);
    // Nor may words from the label travel in an address.
    if (/dishwash|vashmo|125\.00/i.test(decodeURIComponent(request.url())))
      sent.push(request.url());
  });
  await openSample(page);
  await toDetails(page);
  await next(page, 'Check the label');
  await expect(heading(page)).toContainText('to fix before you print');
  expect(sent).toEqual([]);
});

async function addPhoto(page: Page) {
  await page.goto('/check');
  await page
    .getByLabel('Photos of the pack', { exact: true })
    .setInputFiles('tests/photo/pack.jpg');
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible();
}

test('fills in the details from a photo, and never sends the photo', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const sent: string[] = [];
  page.on('request', (request) => {
    const isOurs = new URL(request.url()).origin === baseURL;
    const hasBody = request.method() !== 'GET' || request.postDataBuffer() !== null;
    if (!/^(blob|data):/.test(request.url()) && (!isOurs || hasBody)) sent.push(request.url());
    if (/nirjal|156\.00/i.test(decodeURIComponent(request.url()))) sent.push(request.url());
  });
  // The scanner for barcodes comes from our own site too.
  const scanner = page.waitForResponse(/\/reader\/zxing_reader\.wasm$/, { timeout: 60_000 });
  await addPhoto(page);
  // Without this, the photo reader may use only one processor core.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await next(page, 'Read the photo');
  await expect(heading(page)).toHaveText('Tell us about the pack', { timeout: 60_000 });
  expect((await scanner).status()).toBe(200);
  // The date is printed on the pack, and sizes are only asked of those who want them checked.
  await expect(page.getByLabel('First packing date')).toHaveCount(0);
  await expect(page.getByLabel('Height in mm')).toBeHidden();
  await expect(page.getByText(/real printed size/)).toHaveCount(0);
  await expectAccessible(page);

  await page.getByText('Check the letter sizes too').click();
  await page.getByLabel('Height in mm').fill('220');
  await page.getByLabel('Width in mm').fill('80');
  await next(page, 'Continue to details');
  await expect(heading(page)).toHaveText('Confirm the details');
  const mrp = card(page, 'MRP');
  await openCard(page, 'MRP');
  await expect(mrp.getByLabel('Price in rupees')).toHaveValue('156.00');
  await expect(mrp.getByRole('img', { name: 'MRP in your photo' })).toBeVisible();
  await expect(mrp.getByText('Wrong place on the artwork?')).toHaveCount(0);
  await openCard(page, 'Consumer care');
  await expect(card(page, 'Consumer care').getByLabel('Email')).toHaveValue(
    'care@nirjal.example.com',
  );
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await mrp.getByText('No', { exact: true }).click();
  await next(page, 'Check the label');
  await expect(heading(page)).toHaveText('1 problem on this pack');
  const review = page.getByRole('region', { name: 'Check these yourself' });
  await expect(review.getByRole('heading', { name: 'Letter height' })).toHaveCount(1);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  expect(sent).toEqual([]);
});

test('measures the letters in a photo once a real size is marked', async ({ page }) => {
  test.setTimeout(90_000);
  await addPhoto(page);
  await next(page, 'Read the photo');
  await expect(heading(page)).toHaveText('Tell us about the pack', { timeout: 60_000 });
  await page.getByText('Check the letter sizes too').click();
  await page.getByLabel('Height in mm').fill('180');
  await page.getByLabel('Width in mm').fill('120');
  await page.getByText('Corners of a flat side').click();
  // The size of the main panel is offered, and can be changed.
  const height = page.getByLabel('Real height of this side in mm');
  await expect(height).toHaveValue('180');
  await expect(page.getByLabel('Real width of this side in mm')).toHaveValue('120');
  await height.fill('');
  await next(page, 'Continue to details');
  await expect(page.getByText('Enter a number above zero.')).toHaveCount(1);
  await height.fill('180');

  // One mark is dragged, and one is moved with the arrow keys.
  const mark = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
  // On a phone, the photo is above the questions.
  await mark('Top left corner').scrollIntoViewIfNeeded();
  const before = await mark('Top left corner').boundingBox();
  if (!before) throw new Error('The mark is not on the page');
  const [x, y] = [before.x + before.width / 2, before.y + before.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 6, y - 20, { steps: 4 });
  await expect(page.getByRole('img', { name: 'The photo, enlarged' })).toBeVisible();
  await page.mouse.up();
  const after = await mark('Top left corner').boundingBox();
  expect((after?.y ?? 0) - before.y).toBeCloseTo(-20, 0);
  const label = () => mark('Top right corner').getAttribute('aria-label');
  const first = await label();
  await mark('Top right corner').focus();
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  expect(await label()).not.toBe(first);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await next(page, 'Continue to details');
  await expect(card(page, 'MRP').getByText(/^Digits about \d/)).toBeVisible();
  await next(page, 'Check the label');
  await expect(heading(page)).toContainText('No failures found');
  await expect(page.getByText(/does not show real sizes/)).toHaveCount(0);
});

test('checks the text of an online listing by the rules for listings', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') sent.push(request.url());
  });
  await page.goto('/check');
  await page
    .getByLabel('Or paste the text of the page')
    .fill(
      'Nirjal Floor Cleaner\nManufacturer: Nirjal Hygiene Products Pvt. Ltd., 22 GIDC Estate, Vatva, Ahmedabad, Gujarat 382445\nNet Quantity: 975 ml',
    );
  await next(page, 'Read the listing');
  await expect(heading(page)).toHaveText('Tell us about the product');
  // The panel, the place and the packing date matter only on a pack.
  await expect(page.getByLabel('Height in mm')).toHaveCount(0);
  await expect(page.getByLabel('First packing date')).toHaveCount(0);
  await expectAccessible(page);
  await next(page, 'Continue to details');
  await openCard(page, 'Net quantity');
  await expect(card(page, 'Net quantity').getByLabel('Amount')).toHaveValue('975');
  await card(page, 'MRP').getByText('Not on the listing').click();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await next(page, 'Check the listing');
  await expect(heading(page)).toHaveText('1 problem on this listing');
  await expect(page.getByRole('heading', { name: 'Letter height' })).toHaveCount(0);
  await expectAccessible(page);

  const word = page.waitForEvent('download');
  await next(page, 'Download for Word');
  expect((await word).suggestedFilename()).toMatch(/\.docx$/);
  const pdf = page.waitForEvent('download');
  await next(page, 'Download PDF');
  const file = await pdf;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/);
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe('%PDF-');
  expect(sent).toEqual([]);
});

test('reads a listing from its link', async ({ page }) => {
  // Our server opens the page, so the answer stands in for a shop.
  const text = 'Nirjal Floor Cleaner\nMRP: ₹156.00 (Inclusive of all taxes)\nNet Quantity: 975 ml';
  await page.route('**/api/listing', (route) =>
    route.fulfill({ json: { url: 'https://onlinebazaar.example/p/1', text } }),
  );
  await page.goto('/check');
  const link = page.getByLabel('Link to the product page');
  await link.fill('https://onlinebazaar.example/p/1');
  await expectAccessible(page);
  await next(page, 'Read the listing');
  await expect(heading(page)).toHaveText('Tell us about the product');
  await next(page, 'Continue to details');
  await openCard(page, 'MRP');
  await expect(card(page, 'MRP').getByLabel('Price in rupees')).toHaveValue('156.00');
});

test('does not open links into a private network', async ({ page }) => {
  await page.goto('/check');
  const alert = page.getByRole('main').getByRole('alert').filter({ hasText: /\S/ });
  for (const link of ['https://localhost/admin', 'https://169.254.169.254/latest', 'not a link']) {
    await page.getByLabel('Link to the product page').fill(link);
    await next(page, 'Read the listing');
    await expect(alert).toBeVisible();
    await expect(heading(page)).toHaveText('What do you want to check?');
  }
});

test('lets the user remove photos, and explains ones it cannot read', async ({ page }) => {
  await addPhoto(page);
  await next(page, 'Remove photo 1');
  await expect(page.getByRole('img', { name: 'Photo 1' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Read the/ })).toHaveCount(0);

  const add = (count: number) =>
    page.getByLabel('Photos of the pack', { exact: true }).setInputFiles(
      Array.from({ length: count }, (_, i) => ({
        name: `${i}.jpg`,
        mimeType: 'image/jpeg',
        buffer: Buffer.from('not a photo'),
      })),
    );
  const alert = page.getByRole('main').getByRole('alert');
  await add(7);
  await expect(alert).toContainText('up to 6 photos');
  await expect(page.getByRole('button', { name: 'Add more photos' })).toBeDisabled();
  await next(page, 'Read the 6 photos');
  await expect(alert).toContainText('not a photo we can open', { timeout: 20_000 });
});

test('makes a corrected panel that passes when it is checked as artwork', async ({ page }) => {
  await openSample(page);
  await toDetails(page);
  await card(page, 'Product name').getByText('Yes', { exact: true }).click();
  await next(page, 'Check the label');

  // The unit price and small MRP are fixable. The missing email is not ours to invent.
  const offer = page.getByRole('region', { name: 'Get a corrected panel' });
  await expect(offer.getByRole('listitem')).toHaveText([/Consumer care.*email/]);
  await next(page, 'Add the missing details');
  await card(page, 'Consumer care').getByLabel('Email').fill('care@vashmo.example.in');
  await next(page, 'Check the label');

  await offer.getByLabel('Panel width in mm').fill('5');
  await next(page, 'Make the panel');
  await expect(offer.getByText('Enter a width from 30 to 1000 mm.')).toBeVisible();
  await offer.getByLabel('Panel width in mm').fill('70');
  await page.route('**/panel-font.woff', (route) => route.abort());
  await next(page, 'Make the panel');
  await expect(offer.getByText(/did not load/)).toBeVisible();
  await page.unroute('**/panel-font.woff');
  await next(page, 'Make the panel');
  await expect(offer.getByText('Nothing failed.')).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  const svg = page.waitForEvent('download');
  await next(page, 'Download panel as SVG');
  expect((await svg).suggestedFilename()).toBe('label-panel.svg');
  const pdf = page.waitForEvent('download');
  await next(page, 'Download panel as PDF');
  const file = await (await pdf).path();

  await next(page, 'Check another label');
  await page.getByLabel('Artwork PDF').setInputFiles({
    name: 'label-panel.pdf',
    mimeType: 'application/pdf',
    buffer: await readFile(file),
  });
  await page.getByLabel('Height in mm').fill('120');
  await page.getByLabel('Width in mm').fill('80');
  await toDetails(page);
  await expect(card(page, 'Unit sale price').getByLabel('Price in rupees')).toHaveValue('0.25');
  await next(page, 'Check the label');
  await expect(heading(page)).toHaveText('Every check passed');
});

test('prints a report with every check in it', async ({ page }) => {
  await openSample(page);
  await toDetails(page);
  await next(page, 'Check the label');
  const passed = page.getByRole('heading', { name: /^Net quantity/ });
  await expect(passed).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await expect(passed).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(passed).toBeHidden();
});

test('prints rulers that still match the artwork', async ({ page, isMobile }) => {
  await openSample(page);
  await toDetails(page);
  await next(page, 'Check the label');
  const printed = await getDocument({ data: new Uint8Array(await page.pdf()) }).promise;
  const { items } = await (await printed.getPage(1)).getTextContent();
  const texts = items.flatMap((item) => ('str' in item ? [item] : []));
  const across = (text: string) => {
    const found = texts.find(({ str, transform }) => str === text && transform[1] === 0);
    return Number(found?.transform[4]) + Number(found?.width) / 2;
  };
  // The artwork prints 90 mm wide, less 24 pixels for the side ruler.
  const sheetPoints = ((90 - (24 * 25.4) / 96) * 72) / 25.4;
  test.skip(isMobile, 'Paper is the same size for every device');
  expect((across('70') - across('10')) / sheetPoints).toBeCloseTo(60 / 80, 2);
});
