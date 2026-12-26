// Lets the installed app open without internet. Only an installed app starts this file.
//
// It keeps the public files that are named in /offline-files.js, and nothing else. Accounts, saved
// checks, shared reports and everything under /api always go straight to the server.
importScripts('/offline-files.js');

const { version, readerVersion, pages, files } = self.OFFLINE;
const APP = `labelgauge-app-${version}`;
// The photo reader is large and rarely changes, so a new version of the app keeps it.
const READER = `labelgauge-reader-${readerVersion}`;
const FETCHES_AT_ONCE = 6;
// The server gives the same file whatever these are.
const LOOSELY = { ignoreSearch: true, ignoreVary: true };

const pageSet = new Set(pages);
const fileSet = new Set(files);

self.addEventListener('install', (event) => event.waitUntil(keepApp()));

self.addEventListener('activate', (event) => event.waitUntil(removeOldVersions()));

// The page asks for this when the user chooses to update.
self.addEventListener('message', ({ data }) => {
  if (data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request, pathname));
  else if (fileSet.has(pathname)) event.respondWith(openFile(request, pathname));
  else if (pathname.startsWith('/reader/')) event.respondWith(openReader(event, pathname));
});

/** If one file fails, the whole version is dropped, so half an app is never kept. */
async function keepApp() {
  const cache = await caches.open(APP);
  const waiting = [...pages, ...files];
  const work = async () => {
    for (let path = waiting.pop(); path; path = waiting.pop()) {
      // A built file with the same name has the same content, so it is not fetched again.
      const known = path.startsWith('/_next/') && (await caches.match(path, LOOSELY));
      // Without cookies, so a page can never hold anything about the person.
      const response = known || (await fetch(path, { cache: 'no-cache', credentials: 'omit' }));
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      await cache.put(path, response);
    }
  };
  await Promise.all(Array.from({ length: FETCHES_AT_ONCE }, work));
}

async function removeOldVersions() {
  for (const name of await caches.keys()) {
    if (name.startsWith('labelgauge-') && name !== APP && name !== READER) {
      await caches.delete(name);
    }
  }
  await self.clients.claim();
}

/** All public pages and files come from one version, so they always fit together. */
async function openPage(request, pathname) {
  const cache = await caches.open(APP);
  if (pageSet.has(pathname)) {
    const kept = await cache.match(pathname, LOOSELY);
    if (kept) return kept;
  }
  try {
    return await fetch(request);
  } catch {
    return (await cache.match('/offline', LOOSELY)) ?? Response.error();
  }
}

async function openFile(request, pathname) {
  const cache = await caches.open(APP);
  const kept = await cache.match(pathname, LOOSELY);
  // A kept answer remembers its own address. A new one takes the address that was asked for, whose
  // end tells the photo reader's worker what to load.
  return kept ? new Response(kept.body, kept) : fetch(request);
}

/** The photo reader is kept the first time it is used. */
async function openReader(event, pathname) {
  const cache = await caches.open(READER);
  const kept = await cache.match(pathname, LOOSELY);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (response.status === 200) {
    // A phone with no room left can still read the photo. It only has to load the reader again.
    event.waitUntil(cache.put(pathname, response.clone()).catch(() => undefined));
  }
  return response;
}
