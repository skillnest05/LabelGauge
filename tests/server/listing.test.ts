import type { LookupAddress } from 'node:dns';
import { Readable } from 'node:stream';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { createListingApi } from '../../src/server/listing-api';
import {
  getOverHttps,
  isPublicAddress,
  openPage,
  publicLookup,
  readLink,
  readUpTo,
  type Answer,
  type Get,
} from '../../src/server/open-page';
import { listingText, textOfHtml } from '../../src/server/page-text';
import { mayOpen } from '../../src/server/robots';
import { memoryStore } from '../../src/server/store';

const PRODUCT = `<!doctype html><html><head><title>Shop</title>
<style>p{color:red}</style><script>var a = "<p>MRP: ₹1</p>";</script>
<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Product"],
"name":"Lemon &amp; Lime Dishwash","gtin13":"8901234567894","description":"<p>Cuts grease</p>",
"offers":{"price":"99"}}]}</script></head>
<body><nav>Home <nav>More</nav> Offers</nav><!-- <p>hidden</p> -->
<h1 title="a > b">Dishwash&nbsp;Powder</h1>
<div>M.R.P.: <span>&#8377;125.00</span> <b>(Inclusive of all taxes)</b></div>
<table><tr><td><p>Manufacturer</p></td><td><p>Kaveri Home Care, Bengaluru 560025</p></td></tr>
<tr><th>Net Quantity</th><td>500 g</td></tr></table>
<dl><dt>Country of Origin</dt><dd>India</dd></dl>
<footer>Shop Pvt Ltd, Mumbai 400001</footer></body></html>`;

describe('textOfHtml', () => {
  it('gives the text as people see it, with cells side by side', () => {
    expect(textOfHtml(PRODUCT).split('\n')).toEqual([
      'Dishwash Powder',
      'M.R.P.: ₹125.00 (Inclusive of all taxes)',
      'Manufacturer\tKaveri Home Care, Bengaluru 560025',
      'Net Quantity\t500 g',
      'Country of Origin\tIndia',
    ]);
  });

  it.each([
    ['a < b &amp; c &unknown; &#x20B9;5 &#0;', 'a < b & c &unknown; ₹5'],
    ['one<br>two<svg/>three<svg><text>no</text></svg>', 'one\ntwo\nthree'],
    ['a<script>never closed', 'a'],
    ['a<!-- never closed', 'a'],
    ['a<p title="never closed', 'a'],
    ['<?xml ?><!doctype html>a</3>b', 'ab'],
    ['', ''],
  ])('copes with %s', (html, text) => {
    expect(textOfHtml(html)).toBe(text);
  });

  it('stays quick on pages that are made to be slow', () => {
    const start = performance.now();
    for (const part of ['<', '<script', '<!--', '<a "', '<nav>', '&#', '</', '<p>']) {
      listingText(part.repeat(500_000));
    }
    expect(performance.now() - start).toBeLessThan(8000);
  }, 20_000);
});

describe('listingText', () => {
  it('adds the name and barcode for search engines, but not the asking price', () => {
    const text = listingText(PRODUCT) ?? '';
    expect(text.split('\n')[0]).toBe('Lemon & Lime Dishwash');
    expect(text).toContain('Manufacturer: Kaveri Home Care');
    expect(text).toContain('Cuts grease\nBarcode: 8901234567894');
    expect(text).not.toMatch(/99|Mumbai|Offers/);
  });

  it('starts at the name of the product and leaves out signs that nobody sees', () => {
    const page = (body: string) =>
      `<p>Fast delivery</p>${body}<p>Net Quantity&rlm; : &lrm;75 g</p>`;
    expect(listingText(page('<h1>Soap</h1>'))).toBe('Soap\nNet Quantity: 75 g');
    expect(listingText(page('<h1></h1>'))).toContain('Net Quantity: 75 g');
    expect(listingText(page(''))).toBe('Fast delivery\nNet Quantity: 75 g');
  });

  it('gives nothing for a page without details, such as a check for robots', () => {
    expect(listingText('<p>Type the characters you see in this picture</p>')).toBeUndefined();
    expect(
      listingText('<script type="application/ld+json">{broken</script><p>Hello</p>'),
    ).toBeUndefined();
    expect(listingText('<script type="application/ld+json">[1]')).toBeUndefined();
  });

  it('keeps the details of a very long page, with what stands next to them', () => {
    const filler = Array.from({ length: 3000 }, (_, i) => `<p>Review number ${i} is long</p>`);
    const html = `<h1>Soap</h1>${filler.join('')}<p>Net Quantity</p><p>75 g</p>`;
    const text = listingText(html) ?? '';
    expect(text.length).toBeLessThanOrEqual(20_000);
    expect(text).toMatch(/^Soap\nReview number 0/);
    expect(text).toMatch(/Net Quantity\n75 g$/);
  });
});

describe('mayOpen', () => {
  const ROBOTS = `# Shop
User-agent: *
Disallow: /cart
Disallow: /*/reviews
Allow: /cart/help
Disallow: /*.pdf$
Disallow: /exact$
Disallow:

User-agent: BadRobot
User-agent: Other
Disallow: /`;

  it.each([
    ['/soap', true],
    ['/cart/1', false],
    ['/cart/help', true],
    ['/soap/reviews?page=2', false],
    ['/leaflet.pdf', false],
    ['/leaflet.pdf?x=1', true],
    ['/exact', false],
    ['/exactly', true],
  ])('%s: %s', (path, expected) => {
    expect(mayOpen(ROBOTS, 'LabelGauge', path)).toBe(expected);
  });

  it('follows the group that names the robot, and allows all without rules', () => {
    expect(mayOpen(ROBOTS, 'other', '/soap')).toBe(false);
    expect(mayOpen('', 'LabelGauge', '/soap')).toBe(true);
    expect(mayOpen('Disallow: /', 'LabelGauge', '/soap')).toBe(true);
    const tie = 'User-agent: labelgauge\nDisallow: /a\nAllow: /a\n';
    expect(mayOpen(tie, 'LabelGauge', '/a')).toBe(true);
  });
});

describe('which addresses may be opened', () => {
  it.each([
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f.1/',
    'https://[::1]/',
    'https://localhost/',
    'https://shop.example:8443/',
    'https://user:pass@shop.example/',
    'http://shop.example:81/',
    'ftp://shop.example/',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'soap',
    '',
  ])('refuses %s', (link) => {
    expect(() => readLink(link)).toThrow('Copy the full address');
  });

  it('completes an address, and always uses https', () => {
    expect(readLink(' shop.example/soap?id=1#top ').href).toBe('https://shop.example/soap?id=1');
    expect(readLink('http://shop.example/soap').href).toBe('https://shop.example/soap');
  });

  it.each([
    ['8.8.8.8', true],
    ['10.1.2.3', false],
    ['100.64.0.1', false],
    ['127.0.0.1', false],
    ['169.254.169.254', false],
    ['172.31.255.255', false],
    ['172.32.0.1', true],
    ['192.168.1.1', false],
    ['0.0.0.0', false],
    ['255.255.255.255', false],
    ['2606:4700::1111', true],
    ['::1', false],
    ['::ffff:127.0.0.1', false],
    ['64:ff9b::7f00:1', false],
    ['2002:7f00:1::', false],
    ['fd00::1', false],
    ['fe80::1', false],
    ['not an address', false],
  ])('%s is public: %s', (address, expected) => {
    expect(isPublicAddress(address)).toBe(expected);
  });

  it('refuses a name as soon as one of its addresses is private', async () => {
    const find = (found: LookupAddress[], options = {}, error: Error | null = null) =>
      new Promise((resolve) => {
        const resolver = (_: string, __: object, done: (...args: unknown[]) => void) =>
          done(error, found);
        publicLookup(resolver as never)('shop.example', options, (...answer) => resolve(answer));
      });
    const open = { address: '8.8.8.8', family: 4 };
    const closed = { address: '10.0.0.1', family: 4 };
    expect(await find([open])).toEqual([null, '8.8.8.8', 4]);
    expect(await find([open], { all: true })).toEqual([null, [open]]);
    expect(await find([open, closed])).toMatchObject([{ message: 'not a public address' }, '', 0]);
    expect(await find([])).toMatchObject([{ message: 'not found' }, '', 0]);
    expect(await find([], {}, new Error('no such site'))).toMatchObject([
      { message: 'no such site' },
      '',
      0,
    ]);
  });

  it('never connects to this computer', async () => {
    const get = getOverHttps('https://labelgauge.example');
    const url = new URL('https://localhost/');
    await expect(get(url, AbortSignal.timeout(3000))).rejects.toThrow('not a public address');
  });
});

describe('readUpTo', () => {
  const read = async (data: Buffer, encoding = '', most = 1000) =>
    (await readUpTo(Readable.from([data]), encoding, most)).toString();

  it('unpacks what was sent, and stops at the limit', async () => {
    expect(await read(Buffer.from('soap'))).toBe('soap');
    expect(await read(gzipSync('soap'), 'gzip')).toBe('soap');
    expect(await read(brotliCompressSync('soap'), 'br')).toBe('soap');
    const bomb = gzipSync(Buffer.alloc(50_000_000));
    expect(await read(bomb, 'gzip')).toHaveLength(1000);
  });

  it('fails when the data breaks off', async () => {
    const broken = new Readable({
      read() {
        this.destroy(new Error('broken off'));
      },
    });
    await expect(readUpTo(broken, 'gzip', 1000)).rejects.toThrow('broken off');
  });
});

type Page = Partial<Omit<Answer, 'body'>> & { body?: string | Buffer };
/** A small web. Everything that is not on it gives a 404. */
function web(pages: Record<string, Page>): Get {
  return vi.fn(async (url: URL): Promise<Answer> => {
    const { body = '', ...page } = pages[url.href] ?? { status: 404 };
    return {
      status: 200,
      location: undefined,
      type: 'text/html; charset=utf-8',
      body: async () => Buffer.from(body),
      ...page,
    };
  });
}
const SOAP = 'https://shop.example/soap';
const codeOf = (opened: Promise<unknown>) =>
  opened.then(
    () => 'opened',
    (error: { code: string }) => error.code,
  );

describe('openPage', () => {
  it('follows a page that moved, and asks the robots.txt of each site once', async () => {
    const get = web({
      'https://s.example/1': { status: 301, location: 'https://shop.example/old' },
      'https://shop.example/old': { status: 302, location: '/soap' },
      'https://shop.example/robots.txt': { body: 'User-agent: *\nDisallow: /cart' },
      [SOAP]: { body: PRODUCT },
    });
    const { url, html } = await openPage('https://s.example/1', get);
    expect(url.href).toBe(SOAP);
    expect(html).toBe(PRODUCT);
    expect(get).toHaveBeenCalledTimes(5);
  });

  it('reads the letters as the page says', async () => {
    const page = { body: Buffer.from([0x80, 0x35]), type: 'text/html; charset=windows-1252' };
    expect((await openPage(SOAP, web({ [SOAP]: page }))).html).toBe('€5');
    const unknown = { body: '₹5', type: 'text/html; charset=nonsense' };
    expect((await openPage(SOAP, web({ [SOAP]: unknown }))).html).toBe('₹5');
  });

  const robots = (page: Page) => ({ 'https://shop.example/robots.txt': page });
  const moving = { status: 301, location: '/robots.txt' };
  it.each<[string, Record<string, Page>, string]>([
    ['a page that is not there', {}, 'page-not-found'],
    ['a shop that refuses robots', { [SOAP]: { status: 403 } }, 'page-refused'],
    [
      'a shop that says no in robots.txt',
      { ...robots({ body: 'User-agent: *\nDisallow: /' }), [SOAP]: {} },
      'page-refused',
    ],
    ['a robots.txt that is broken', { ...robots({ status: 503 }), [SOAP]: {} }, 'page-refused'],
    ['a robots.txt that keeps moving', { ...robots(moving), [SOAP]: {} }, 'page-refused'],
    ['a file', { [SOAP]: { type: 'application/pdf' } }, 'page-empty'],
    ['a page that keeps moving', { [SOAP]: { status: 301, location: SOAP } }, 'page-not-found'],
    [
      'a page that moves to a private address',
      { [SOAP]: { status: 301, location: 'http://169.254.169.254/latest' } },
      'bad-link',
    ],
  ])('gives up on %s', async (_, pages, code) => {
    expect(await codeOf(openPage(SOAP, web(pages)))).toBe(code);
  });

  it('gives up when there is no answer', async () => {
    const get: Get = () => Promise.reject(new Error('no such site'));
    expect(await codeOf(openPage(SOAP, get))).toBe('page-not-found');
  });
});

describe('the request of the checker', () => {
  const api = (pages: Record<string, Page>) =>
    createListingApi({ get: web(pages), count: memoryStore().count, secret: 'only for tests' });
  const request = (url: unknown, headers: HeadersInit = {}) =>
    new Request('https://labelgauge.example/api/listing', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin', ...headers },
      body: JSON.stringify({ url }),
    });
  const codeFrom = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

  it('gives the text of the page, and no more', async () => {
    const response = await api({ [SOAP]: { body: PRODUCT } })(request(SOAP));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const { url, text } = (await response.json()) as { url: string; text: string };
    expect(url).toBe(SOAP);
    expect(text).toContain('Net Quantity: 500 g');
    expect(text).not.toContain('<');
  });

  it('says what went wrong', async () => {
    const read = api({ [SOAP]: { body: '<p>Hello</p>' } });
    expect(await codeFrom(await read(request(SOAP)))).toBe('page-empty');
    expect(await codeFrom(await read(request('https://127.0.0.1/')))).toBe('bad-link');
    expect(await codeFrom(await read(request(5)))).toBe('invalid');
    const other = request(SOAP, { 'sec-fetch-site': 'cross-site' });
    expect(await codeFrom(await read(other))).toBe('other-site');
  });

  it('allows each visitor thirty pages in an hour', async () => {
    const read = api({ [SOAP]: { body: PRODUCT } });
    const from = (address: string) => read(request(SOAP, { 'x-forwarded-for': address }));
    for (let i = 0; i < 30; i++) expect((await from('1.2.3.4')).status).toBe(200);
    expect(await codeFrom(await from('1.2.3.4'))).toBe('too-many');
    expect((await from('5.6.7.8')).status).toBe(200);
  });
});
