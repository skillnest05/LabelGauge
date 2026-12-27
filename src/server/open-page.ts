import { lookup as lookUp, type LookupAddress } from 'node:dns';
import { get as httpsGet } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import type { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { ApiError } from './http';
import { mayOpen } from './robots';

export const ROBOT = 'LabelGauge';
/** Product pages are long, but what comes after this is not read. */
const MOST_BYTES = 4_000_000;
const MOST_MS = 12_000;
const MOST_MOVES = 4;

/** Addresses that lead into a private network, or to the server itself. */
const notPublic = new BlockList();
for (const range of [
  '0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24',
  '192.0.2.0/24 192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24',
  '224.0.0.0/3',
]
  .join(' ')
  .split(' ')) {
  const [address = '', bits] = range.split('/');
  notPublic.addSubnet(address, Number(bits), 'ipv4');
}
// Only 2000::/3 is in use for the public internet. Some of it stands for other addresses.
const publicSix = new BlockList();
publicSix.addSubnet('2000::', 3, 'ipv6');
notPublic.addSubnet('2001::', 23, 'ipv6');
notPublic.addSubnet('2001:db8::', 32, 'ipv6');
notPublic.addSubnet('2002::', 16, 'ipv6');
notPublic.addSubnet('3fff::', 20, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const kind = isIP(address);
  if (kind === 4) return !notPublic.check(address, 'ipv4');
  return kind === 6 && publicSix.check(address, 'ipv6') && !notPublic.check(address, 'ipv6');
}

/** The address of a page that may be opened: on the public web, without a port or a password. */
export function readLink(link: string): URL {
  const text = link.trim();
  const full = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
  const url = URL.canParse(full) ? new URL(full) : undefined;
  if (url?.protocol === 'http:' && url.port === '') url.protocol = 'https:';
  const isFine =
    url?.protocol === 'https:' &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    /\.[a-z][a-z\d-]*\.?$/i.test(url.hostname);
  if (!isFine) throw new ApiError('bad-link');
  url.hash = '';
  return url;
}

/**
 * Finds the address of a site and refuses private ones. The connection uses exactly what is
 * checked here, so a site cannot give another address the second time.
 */
export const publicLookup =
  (resolve: typeof lookUp = lookUp): LookupFunction =>
  (hostname, options, callback) =>
    resolve(hostname, { ...options, all: true }, (error, found: LookupAddress[]) => {
      const [first] = found ?? [];
      if (error || !first) return callback(error ?? new Error('not found'), '', 0);
      if (!found.every(({ address }) => isPublicAddress(address))) {
        return callback(new Error('not a public address'), '', 0);
      }
      if (options.all) callback(null, found);
      else callback(null, first.address, first.family);
    });

export interface Answer {
  status: number;
  /** Where the page has moved to. */
  location: string | undefined;
  type: string;
  body: () => Promise<Buffer>;
}
export type Get = (url: URL, signal: AbortSignal) => Promise<Answer>;

const DECODERS: Record<string, () => NodeJS.ReadWriteStream & Readable> = {
  br: createBrotliDecompress,
  gzip: createGunzip,
  deflate: createInflate,
};

/** Reads up to a number of bytes, counted after unpacking, and drops the rest. */
export async function readUpTo(stream: Readable, encoding: string, most: number): Promise<Buffer> {
  const decoder = DECODERS[encoding]?.();
  if (decoder) {
    stream.on('error', (error) => decoder.destroy(error));
    stream.pipe(decoder);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of decoder ?? stream) {
      chunks.push(chunk as Buffer);
      size += (chunk as Buffer).length;
      if (size >= most) break;
    }
  } finally {
    stream.destroy();
  }
  return Buffer.concat(chunks).subarray(0, most);
}

export const getOverHttps =
  (siteUrl: string): Get =>
  (url, signal) =>
    new Promise((resolve, reject) => {
      const headers = {
        // Says honestly who asks, so that a shop can refuse.
        'user-agent': `${ROBOT}/1.0 (+${siteUrl})`,
        accept: 'text/html,text/plain;q=0.8',
        'accept-language': 'en-IN,en;q=0.8',
        'accept-encoding': 'gzip, br',
      };
      const lookup = publicLookup();
      httpsGet(url, { headers, lookup, signal, agent: false }, (response) => {
        // Without this, an answer that nobody reads could end the server when it breaks off.
        response.on('error', () => undefined);
        const encoding = response.headers['content-encoding'] ?? '';
        resolve({
          status: response.statusCode ?? 0,
          location: response.headers.location,
          type: response.headers['content-type'] ?? '',
          body: () => readUpTo(response, encoding, MOST_BYTES),
        });
      }).on('error', reject);
    });

function decoderFor(type: string): TextDecoder {
  try {
    return new TextDecoder(/charset=["']?([\w-]+)/i.exec(type)?.[1] ?? 'utf-8');
  } catch {
    return new TextDecoder();
  }
}

/** Opens one page like a polite robot: it asks robots.txt first, and takes no for an answer. */
export async function openPage(link: string, get: Get): Promise<{ url: URL; html: string }> {
  const signal = AbortSignal.timeout(MOST_MS);
  const asked = new Map<string, string>();

  const robotsOf = async ({ origin }: URL): Promise<string> => {
    let url = new URL('/robots.txt', origin);
    for (let moves = 0; moves <= MOST_MOVES; moves++) {
      const answer = await get(url, signal);
      if (answer.status >= 300 && answer.status < 400 && answer.location) {
        url = readLink(new URL(answer.location, url).href);
        continue;
      }
      if (answer.status >= 500) throw new ApiError('page-refused');
      // Without a robots.txt, everything may be opened.
      return answer.status === 200 ? (await answer.body()).toString('utf8') : '';
    }
    throw new ApiError('page-refused');
  };

  try {
    let url = readLink(link);
    for (let moves = 0; moves <= MOST_MOVES; moves++) {
      const robots = asked.get(url.origin) ?? (await robotsOf(url));
      asked.set(url.origin, robots);
      if (!mayOpen(robots, ROBOT, url.pathname + url.search)) throw new ApiError('page-refused');
      const answer = await get(url, signal);
      const { status, location, type } = answer;
      if (status >= 300 && status < 400 && location) {
        url = readLink(new URL(location, url).href);
        continue;
      }
      if (status === 404 || status === 410) throw new ApiError('page-not-found');
      if (status !== 200) throw new ApiError('page-refused');
      if (!/html|text\/plain/i.test(type)) throw new ApiError('page-empty');
      return { url, html: decoderFor(type).decode(await answer.body()) };
    }
    throw new ApiError('page-not-found');
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // No such site, no answer in time, a broken connection or a private address.
    throw new ApiError('page-not-found');
  }
}
