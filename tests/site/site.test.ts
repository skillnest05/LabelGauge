import { existsSync, readFileSync } from 'node:fs';
import { create } from 'fontkit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkLabel, RULES } from '../../src/core/rules';
import { demoFinding } from '../../src/site/demo';
import { EXAMPLE_PACKED_ON, exampleLabel } from '../../src/site/example-label';
import { GUIDES, resultOfExample } from '../../src/site/guides';
import { FONTS, textSizeFor } from '../../src/site/text-size';
import { unitPriceFor } from '../../src/site/unit-price';

describe('rule guides', () => {
  it('starts from an example label that passes every check', () => {
    const result = checkLabel(exampleLabel(), EXAMPLE_PACKED_ON);
    expect(result).toMatchObject({ status: 'checked', verdict: 'pass' });
  });

  it.each(GUIDES.flatMap((guide) => guide.examples.map((item) => [guide.slug, item] as const)))(
    '%s: the checker agrees with the example $label',
    (slug, example) => {
      const guide = GUIDES.find((item) => item.slug === slug);
      const finding = resultOfExample(example);
      expect(finding.verdict).toBe(example.verdict);
      expect(guide?.rules).toContain(example.rule);
    },
  );

  it('gives each guide its own address, title and description', () => {
    for (const key of ['slug', 'title', 'description'] as const) {
      expect(new Set(GUIDES.map((guide) => guide[key])).size).toBe(GUIDES.length);
    }
    for (const { slug, title, description } of GUIDES) {
      expect(slug).toMatch(/^[a-z-]+$/);
      expect(`${title} | LabelGauge`.length).toBeLessThanOrEqual(65);
      expect(description.length).toBeGreaterThan(70);
      expect(description.length).toBeLessThanOrEqual(160);
    }
  });

  it('names only rules that exist', () => {
    const known = RULES.map((rule) => rule.id);
    for (const { rules } of GUIDES) for (const id of rules) expect(known).toContain(id);
  });
});

describe('the size demo', () => {
  it('gives the same answer as the checker around the 1.5 mm limit', () => {
    expect(demoFinding(2).verdict).toBe('pass');
    expect(demoFinding(1.5).verdict).toBe('review');
    expect(demoFinding(1.4)).toMatchObject({
      verdict: 'fail',
      expected: 'at least 1.5 mm',
      actual: '1.4 mm',
    });
  });
});

describe('unit price calculator', () => {
  it.each([
    ['125', '500', 'g', ['Rs 0.25 per g']],
    ['99.50', '1.5', 'kg', ['Rs 66.33 per kg']],
    ['60', '0.75', 'L', ['Rs 0.08 per ml']],
    ['100', '1', 'kg', ['Rs 0.10 per g', 'Rs 100.00 per kg']],
    ['90', '6', 'piece', ['Rs 15.00 per piece']],
  ] as const)('Rs %s for %s %s', (price, amount, unit, prices) => {
    expect(unitPriceFor(price, amount, unit)).toMatchObject({ prices });
  });

  it('says when no unit price is needed, and when the unit on the pack is wrong', () => {
    expect(unitPriceFor('100', '1', 'piece')).toMatchObject({ isNeeded: false });
    expect(unitPriceFor('60', '0.75', 'L')).toMatchObject({ writeAs: '750 ml' });
    expect(unitPriceFor('60', '1500', 'ml')).toMatchObject({ writeAs: '1.5 L' });
    expect(unitPriceFor('60', '750', 'ml')).not.toHaveProperty('writeAs');
  });

  it.each([
    ['', '500'],
    ['125', ''],
    ['0', '500'],
    ['125', '0'],
    ['-5', '500'],
    ['1.234', '500'],
    ['1e3', '500'],
    ['125', '0.0001'],
    ['12,50', '5'],
  ])('gives no price for "%s" and "%s"', (price, amount) => {
    expect(unitPriceFor(price, amount, 'g')).toBeUndefined();
  });

  it('agrees with the checker for the price it gives', () => {
    const label = exampleLabel({
      mrp: { paise: 12500, saysInclusiveOfAllTaxes: true, contrastRatio: 12 },
      unitPrice: { paise: 25, per: 'g' },
    });
    const { findings } = checkLabel(label, EXAMPLE_PACKED_ON) as { findings: { ruleId: string }[] };
    const price = findings.find((finding) => finding.ruleId === 'LG-10');
    expect(price).toMatchObject({ verdict: 'pass', expected: 'Rs 0.25 per g' });
    expect(unitPriceFor('125', '500', 'g')?.prices).toEqual(['Rs 0.25 per g']);
  });
});

describe('text size tool', () => {
  it('gives the height for the panel, and a point size that the checker passes', () => {
    const size = textSizeFor({ marking: 'printed', shape: 'box', heightMm: 120, widthMm: 80 });
    expect(size).toMatchObject({ areaCm2: 96, minimumMm: 1.5 });
    for (const { name, points } of size.fonts) {
      const font = FONTS.find((item) => item.name === name);
      const heightMm = ((points * (font?.digits ?? 0)) / 72) * 25.4;
      expect(demoFinding(heightMm).verdict).toBe('pass');
      expect(demoFinding(heightMm - 0.1).verdict).not.toBe('pass');
    }
  });

  const files: Record<string, string> = {
    Arial: 'C:/Windows/Fonts/arial.ttf',
    Calibri: 'C:/Windows/Fonts/calibri.ttf',
    'Times New Roman': 'C:/Windows/Fonts/times.ttf',
    Lato: 'node_modules/@fontsource/lato/files/lato-latin-400-normal.woff',
    'Noto Sans': 'node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff',
  };
  it.each(FONTS)('knows the real letter heights of $name', ({ name, digits, small }) => {
    const file = files[name] ?? '';
    // The Windows fonts are not on every computer.
    if (file.startsWith('C:') && !existsSync(file)) return;
    const font = create(readFileSync(file)) as unknown as {
      unitsPerEm: number;
      glyphForCodePoint(code: number): { path: { bbox: { minY: number; maxY: number } } };
    };
    const shortest = (letters: string) =>
      Math.min(
        ...[...letters].map((letter) => {
          const { minY, maxY } = font.glyphForCodePoint(letter.codePointAt(0) ?? 0).path.bbox;
          return (maxY - minY) / font.unitsPerEm;
        }),
      );
    expect(shortest('0123456789ABCDEFGHIKLMNOPRSTUVWXYZ')).toBeCloseTo(digits, 3);
    expect(shortest('acemnorsuvwxz')).toBeCloseTo(small, 3);
  });
});

describe('the address of the site', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['https://labels.example', 'app.vercel.example', 'https://labels.example'],
    ['', 'app.vercel.example', 'https://app.vercel.example'],
    ['', '', 'http://localhost:3000'],
  ])('uses "%s", then "%s", then this computer', async (ours, vercel, address) => {
    vi.stubEnv('BETTER_AUTH_URL', ours);
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', vercel);
    vi.resetModules();
    expect((await import('../../src/site/url')).SITE_URL).toBe(address);
  });
});
