import type { MetadataRoute } from 'next';
import { CHECKED_ON, GUIDES } from '../site/guides';
import { SITE_URL } from '../site/url';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    '',
    '/check',
    '/rules',
    '/tools/unit-price-calculator',
    '/tools/label-text-size',
    '/gauge-card',
    '/accuracy',
    '/install',
    '/privacy',
  ];
  return [
    ...pages.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...GUIDES.map(({ slug }) => ({ url: `${SITE_URL}/rules/${slug}`, lastModified: CHECKED_ON })),
  ];
}
