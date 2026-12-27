// Makes the icons and pictures that a phone shows when it installs the app. Run after a build, when
// the logo or the checker changes, with: npm run app-images
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startSite } from './site-server.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const logo = readFileSync(`${root}/src/app/icon.svg`, 'utf8');
mkdirSync(`${root}/public/app`, { recursive: true });

/** Some browsers ask for an .ico file. It is a PNG with a short header in front. */
function asIco(png, size) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, png]);
}

const { address, stop } = await startSite(3220);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [path, size, scale] of [
    ['public/app/icon-192.png', 192, 1],
    ['public/app/icon-512.png', 512, 1],
    // A phone may cut off everything outside a circle that is 80% as wide.
    ['public/app/icon-cut.png', 512, 0.72],
    ['src/app/apple-icon.png', 180, 0.86],
    ['src/app/favicon.ico', 48, 1],
  ]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>body{margin:0;background:${scale === 1 ? 'none' : '#1d2733'}}svg{display:block;width:100vw;transform:scale(${scale})}</style>${logo}`,
    );
    const picture = await page.screenshot({ omitBackground: true });
    writeFileSync(`${root}/${path}`, path.endsWith('.ico') ? asIco(picture, size) : picture);
    await page.close();
  }

  const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
  for (const [name, options] of [
    ['phone', { viewport: { width: 412, height: 732 }, deviceScaleFactor: 2, isMobile: true }],
    ['computer', { viewport: { width: 1280, height: 800 } }],
  ]) {
    const page = await browser.newPage(options);
    const save = async (step) =>
      writeFileSync(`${root}/public/app/${name}-${step}.png`, await page.screenshot());
    await page.goto(`${address}/check`);
    if (name === 'phone') await save('start');
    await press(page, 'Try the sample label');
    const size = page.getByRole('group', { name: /real printed size/ });
    await size.getByText('Yes').click();
    await page.getByLabel('First packing date').fill('2026-12-01');
    for (const question of [/know its size/, /unfit to eat/]) {
      await page.getByRole('group', { name: question }).getByText('No', { exact: true }).click();
    }
    await press(page, 'Continue to details');
    await press(page, 'Check the label');
    const result = page.getByRole('heading', { level: 1 });
    await result.filter({ hasText: 'to fix' }).waitFor();
    await page.waitForTimeout(500);
    await save('result');
  }
} finally {
  await browser.close();
  stop();
}
