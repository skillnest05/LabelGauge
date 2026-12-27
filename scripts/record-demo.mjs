// Records the demo video from the built site, into docs/demo.mp4. Needs ffmpeg.
// Run after a build, with: npm run demo
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { startSite } from './site-server.mjs';

const folder = mkdtempSync(join(tmpdir(), 'labelgauge-demo-'));
const { address, stop } = await startSite(3219);
const browser = await chromium.launch({ channel: 'chrome' });
const frames = [];

/** A pointer and a caption bar that stay on every page. */
function addOverlay() {
  const make = () => {
    const caption = document.createElement('div');
    caption.style.cssText =
      'position:fixed;z-index:99999;left:0;right:0;bottom:0;padding:16px 40px;background:#1d2733;color:#fff;font:480 25px/1.25 var(--text);text-align:center';
    caption.textContent = sessionStorage.getItem('caption') ?? '';
    const pointer = document.createElement('div');
    pointer.innerHTML =
      '<svg width="34" height="42" viewBox="0 0 17 21"><path d="M1 1v15l4-3.6L7.600 19l3-1.300-2.700-6.200H14z" fill="#000" stroke="#fff" stroke-width="1.500"/></svg>';
    pointer.style.cssText = 'position:fixed;z-index:100000;pointer-events:none';
    const place = (x, y) => {
      pointer.style.left = `${x}px`;
      pointer.style.top = `${y}px`;
      sessionStorage.setItem('pointer', JSON.stringify([x, y]));
    };
    place(...JSON.parse(sessionStorage.getItem('pointer') ?? '[640,400]'));
    addEventListener('mousemove', ({ clientX, clientY }) => place(clientX, clientY), true);
    window.say = (text) => {
      caption.textContent = text;
      sessionStorage.setItem('caption', text);
    };
    document.documentElement.append(caption, pointer);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', make);
  else make();
}

try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
  });
  await context.addInitScript(addOverlay);
  const page = await context.newPage();
  const pause = (ms) => page.waitForTimeout(ms);
  const say = (text) => page.evaluate((words) => window.say(words), text);
  let pointer = [640, 400];

  /** Glides like a hand, so a viewer can follow. */
  const moveTo = async (x, y) => {
    const [fromX, fromY] = pointer;
    const steps = 24;
    for (let i = 1; i <= steps; i++) {
      const eased = (1 - Math.cos((Math.PI * i) / steps)) / 2;
      await page.mouse.move(fromX + (x - fromX) * eased, fromY + (y - fromY) * eased);
      await pause(16);
    }
    pointer = [x, y];
  };
  /** Scrolls so the item is a little above the middle, clear of the caption. */
  const show = async (item, from = 0.4) => {
    const { y, height } = await item.evaluate((node) => {
      const { y, height } = node.getBoundingClientRect();
      return { y, height };
    });
    const top = height > 400 ? 40 : 720 * from - height / 2;
    await page.evaluate((by) => window.scrollBy({ top: by, behavior: 'smooth' }), y - top);
    await pause(700);
  };
  const press = async (item) => {
    await show(item);
    const { x, y, width, height } = await item.boundingBox();
    await moveTo(x + Math.min(width / 2, 120), y + height / 2);
    await pause(250);
    await item.click({ position: { x: Math.min(width / 2, 120), y: height / 2 } });
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const heading = (name) => page.getByRole('heading', { level: 1, name }).waitFor();

  await page.goto(address);
  await say('Is the text on your pack big enough for the law in India?');
  await page.screencast.start({
    size: { width: 1920, height: 1080 },
    quality: 95,
    onFrame: ({ data, timestamp }) => {
      const file = join(folder, `${frames.length}.jpg`);
      writeFileSync(file, data);
      frames.push({ file, timestamp });
    },
  });
  await pause(2800);

  await say('LabelGauge measures the letters, in real millimetres');
  const slider = page.getByRole('slider');
  await show(slider, 0.75);
  const { x, y, width, height } = await slider.boundingBox();
  const at = async () => {
    const share = (Number(await slider.inputValue()) - 0.8) / 1.8;
    return x + 8 + share * (width - 16);
  };
  await moveTo(await at(), y + height / 2);
  await page.mouse.down();
  await moveTo(x + width * 0.25, y + height / 2);
  await pause(1300);
  await moveTo(x + width * 0.97, y + height / 2);
  await page.mouse.up();
  await pause(1600);

  await say('Add your artwork. It never leaves your browser');
  await press(page.getByRole('link', { name: 'Check a label' }).first());
  await heading(/./);
  await pause(1300);
  await press(button('Try the sample label'));
  await heading('Tell us about the pack');
  await say('Confirm the real size of the pack');
  await pause(900);
  await press(page.getByRole('group', { name: /real printed size/ }).getByText('Yes'));
  await page.getByLabel('First packing date').fill('2026-12-01');
  for (const question of [/know its size/, /unfit to eat/]) {
    await press(page.getByRole('group', { name: question }).getByText('No', { exact: true }));
  }
  await pause(500);
  await press(button('Continue to details'));

  await heading('Confirm the details');
  await say('It finds the MRP, quantity, dates and addresses. You confirm them');
  await pause(1800);
  const card = (name) => page.getByRole('region', { name, exact: true });
  await show(card('MRP'));
  await pause(1300);
  await press(card('Product name').getByText('Yes', { exact: true }));
  await pause(500);
  await press(button('Check the label'));

  await heading(/problems to fix/);
  await say('Each problem comes with its rule and the size it should be');
  await pause(2600);
  const fixes = page.getByRole('region', { name: 'Fix these before printing' });
  await press(fixes.getByRole('button', { name: 'Look closer' }).last());
  await say('See the exact letters, with a bar at the size the law asks for');
  await show(page.getByText(/The bar is/));
  await pause(3000);

  await say('Fix what is missing, then make a corrected panel');
  const offer = page.getByRole('region', { name: 'Get a corrected panel' });
  await press(offer.getByRole('button', { name: 'Add the missing details' }));
  await heading('Confirm the details');
  const email = card('Consumer care').getByLabel('Email');
  await press(email);
  await email.pressSequentially('care@vashmo.example.in', { delay: 45 });
  await pause(500);
  await press(button('Check the label'));
  await heading(/problems? to fix/);
  await press(offer.getByRole('button', { name: 'Make the panel' }));
  await offer.getByRole('button', { name: 'Download panel as PDF' }).waitFor();
  await say('The new panel is measured again before you get it');
  await show(offer);
  await pause(3400);

  await page.goto(`${address}/accuracy`);
  await say('Tested on 40 made-up labels. The first run caught 31 of 33 mistakes');
  await pause(1200);
  await show(page.getByRole('heading', { name: /planted mistakes/ }), 0.15);
  await pause(3000);
  await say('LabelGauge. Made by SKILLNEST');
  await page.evaluate(() => window.scrollTo({ top: 1e6, behavior: 'smooth' }));
  await pause(2800);
  await page.screencast.stop();
} finally {
  await browser.close();
  stop();
}

const list = frames.map(({ file, timestamp }, i) => {
  const next = frames[i + 1]?.timestamp ?? timestamp + 500;
  return `file '${file.replaceAll('\\', '/')}'\nduration ${(next - timestamp) / 1000}`;
});
writeFileSync(
  join(folder, 'list.txt'),
  `${list.join('\n')}\nfile '${frames.at(-1).file.replaceAll('\\', '/')}'\n`,
);
const input = ['-f', 'concat', '-safe', '0', '-i', join(folder, 'list.txt')];
const output = [
  '-r',
  '30',
  '-c:v',
  'libx264',
  '-crf',
  '22',
  '-preset',
  'slow',
  '-pix_fmt',
  'yuv420p',
];
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  ...input,
  ...output,
  '-movflags',
  '+faststart',
  'docs/demo.mp4',
]);
rmSync(folder, { recursive: true });
console.log(`Recorded docs/demo.mp4 from ${frames.length} frames`);
