import type { MetadataRoute } from 'next';
import { SITE_URL } from '../site/url';

/** Private pages say "noindex" themselves, which only works if search engines may read them. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
