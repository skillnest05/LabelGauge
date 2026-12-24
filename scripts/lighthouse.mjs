// Scores the built site with Lighthouse on a simulated phone. Fails below 95 out of 100.
// Run after a build, with: npm run lighthouse
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { startSite } from './site-server.mjs';

const LOWEST = 95;
const PORT = 3218;
const PAGES = [
  '/',
  '/check',
  '/tools/unit-price-calculator',
  '/tools/label-text-size',
  '/rules/letter-size',
  '/accuracy',
];

const { address: site, stop } = await startSite(PORT);
let chrome;
try {
  chrome = await launch({ chromeFlags: ['--headless=new'] });
  // One at a time, because pages that load together slow each other down.
  for (const path of PAGES) {
    const run = async (options) => {
      const settings = { port: chrome.port, logLevel: 'silent', ...options };
      return (await lighthouse(site + path, settings)).lhr;
    };
    const { categories, audits } = await run();
    // Speed scores change by several points from run to run, so the middle one of three counts.
    const speeds = [categories.performance.score];
    while (speeds.length < 3) {
      const { performance } = (await run({ onlyCategories: ['performance'] })).categories;
      speeds.push(performance.score);
    }
    categories.performance.score = speeds.sort((a, b) => a - b)[1];
    const scores = Object.values(categories).map(({ title, score }) => [
      title,
      Math.round(score * 100),
    ]);
    console.log(
      path,
      scores.map(([title, score]) => `${title} ${score}`).join(', '),
      `(speed runs ${speeds.map((score) => Math.round(score * 100)).join(' ')})`,
      `main content ${audits['largest-contentful-paint'].displayValue}`,
    );
    if (scores.some(([, score]) => score < LOWEST)) {
      process.exitCode = 1;
      const isPoor = ({ score, scoreDisplayMode }) =>
        score !== null && score < 0.9 && scoreDisplayMode !== 'informative';
      for (const audit of Object.values(audits).filter(isPoor)) {
        console.log(`  ${audit.id}: ${audit.displayValue ?? audit.title}`);
      }
    }
  }
} finally {
  await chrome?.kill();
  stop();
}
