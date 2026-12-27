import { z } from 'zod';
import {
  ApiError,
  errorResponse,
  isSameSite,
  json,
  limiterWith,
  readJson,
  visitorOf,
} from './http';
import { openPage, type Get } from './open-page';
import { listingText } from './page-text';

const linkSchema = z.object({ url: z.string().trim().min(4).max(2000) });
/** For each network address, and for everyone together, so that nobody can flood a shop. */
const HOURLY = { each: 30, all: 600 };

/** Opens one product page for the checker. It needs no account, and nothing of it is kept. */
export function createListingApi({
  get,
  count,
  secret,
  now = () => new Date(),
}: {
  get: Get;
  count: (key: string, until: Date) => Promise<number>;
  secret: string;
  now?: () => Date;
}) {
  const limit = limiterWith(count, now);
  return async (request: Request): Promise<Response> => {
    try {
      if (!isSameSite(request)) throw new ApiError('other-site');
      const { url: link } = await readJson(request, linkSchema, 5000);
      await limit('listing', visitorOf(request, secret), HOURLY.each);
      await limit('listing', 'everyone', HOURLY.all);
      const { url, html } = await openPage(link, get);
      const text = listingText(html);
      if (!text) throw new ApiError('page-empty');
      return json({ url: url.href, text });
    } catch (error) {
      return errorResponse(error);
    }
  };
}
