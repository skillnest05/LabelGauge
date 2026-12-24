const { BETTER_AUTH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;

/** The public address of the site, used in links that leave it, such as the sitemap. */
export const SITE_URL =
  BETTER_AUTH_URL ||
  (VERCEL_PROJECT_PRODUCTION_URL && `https://${VERCEL_PROJECT_PRODUCTION_URL}`) ||
  'http://localhost:3000';
