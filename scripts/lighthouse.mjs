// Scores the built site with Lighthouse on a simulated phone. Fails below 95 out of 100.
// Run after a build, with: npm run lighthouse
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { startSite } from './site-server.mjs';

const LOWEST = 95;
const TRIES = 5;
const PORT = 3218;
const PAGES = [
  '/',
  '/check',
  '/tools/unit-price-calculator',
  '/tools/label-text-size',
  '/rules/letter-size',
  '/accuracy',
  '/install',
];

const { address: site, stop } = await startSite(PORT);
let chrome;
try {
  chrome = await launch({ chromeFlags: ['--headless=new'] });
  // One at a time, because pages that load together slow each other down.
  for (const path of PAGES) {
    const run = async (options) => {
      const settings = { port: chrome.port, logLevel: 'silent', ...options };
      // Lighthouse sometimes fails to record a page and asks to be run again. That is not a score.
      for (let tries = 1; ; tries++) {
        const { lhr } = await lighthouse(site + path, settings);
        if (!lhr.runtimeError) return lhr;
        const { code, message } = lhr.runtimeError;
        if (tries === TRIES) throw new Error(`${path} could not be measured: ${message}`);
        console.log(`${path} was not recorded (${code}), so it is measured again`);
      }
    };
    const { categories, audits } = await run();
    // Speed scores change by several points from run to run, so the middle one of three counts.
    // If that is too low, two more runs show whether the page or the computer was slow.
    const speeds = [categories.performance.score];
    const middle = () => speeds.sort((a, b) => a - b)[(speeds.length - 1) / 2];
    const isSlow = () => Math.round(middle() * 100) < LOWEST;
    while (speeds.length < 3 || (speeds.length < 5 && (speeds.length === 4 || isSlow()))) {
      const { performance } = (await run({ onlyCategories: ['performance'] })).categories;
      speeds.push(performance.score);
    }
    categories.performance.score = middle();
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
    const tooLow = scores.filter(([, score]) => score < LOWEST);
    if (tooLow.length > 0) {
      process.exitCode = 1;
      const reason = tooLow.map(([title, score]) => `${title} ${score}`).join(', ');
      // Shows the reason on the page of the run.
      if (process.env.CI) console.log(`::error title=Lighthouse ${path}::${reason}`);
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
