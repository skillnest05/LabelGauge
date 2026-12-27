import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import sitemap from '../sitemap';

// Made once, during the build, when the finished browser files are already on the disk.
export const dynamic = 'force-static';

const ROOT = process.cwd();
const NOT_NEEDED = /(^|\/)(LICENSE|opengraph-image)|\.map$/;

/** Every file in a folder, as the address that a browser asks for. */
function filesIn(folder: string, address: string): string[] {
  return readdirSync(/* turbopackIgnore: true */ `${ROOT}/${folder}`, { recursive: true })
    .map((name) => String(name).replaceAll('\\', '/'))
    .filter((name) => !NOT_NEEDED.test(name))
    .filter((name) => statSync(/* turbopackIgnore: true */ `${ROOT}/${folder}/${name}`).isFile())
    .map((name) => `${address}/${name}`)
    .sort();
}

const hashOf = (paths: string[]) => {
  const hash = createHash('sha256');
  for (const path of paths) {
    hash.update(path).update(readFileSync(/* turbopackIgnore: true */ `${ROOT}/${path}`));
  }
  return hash.digest('hex').slice(0, 16);
};

/**
 * The list for public/sw.js of what an installed app keeps on the phone. It names only public pages
 * and files. Accounts, saved checks and shared reports are not in it, so they are never kept.
 */
export function GET() {
  const built = filesIn('.next/static', '/_next/static');
  const others = [
    ...filesIn('public/pdfjs', '/pdfjs'),
    ...filesIn('public/report-fonts', '/report-fonts'),
    '/panel-font.woff',
    '/sample-label.pdf',
    '/gauge-card.pdf',
  ];
  const pages = [...sitemap().map(({ url }) => new URL(url).pathname), '/offline'];
  const list = {
    // Names in `built` change with every build, and the other files are compared by content.
    version: createHash('sha256')
      .update(built.join() + pages.join() + hashOf(others.map((path) => `public${path}`)))
      .digest('hex')
      .slice(0, 16),
    readerVersion: hashOf(filesIn('public/reader', 'public/reader')),
    pages,
    files: [...built, ...others],
  };
  return new Response(`self.OFFLINE = ${JSON.stringify(list)};\n`, {
    headers: {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
    },
  });
}
