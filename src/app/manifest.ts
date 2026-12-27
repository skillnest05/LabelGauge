import type { MetadataRoute } from 'next';

/** Tells a phone or computer how to install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'LabelGauge',
    short_name: 'LabelGauge',
    description:
      "Check pack artwork, packs and online listings against India's packaged goods label rules.",
    lang: 'en-IN',
    start_url: '/check',
    scope: '/',
    display: 'standalone',
    background_color: '#dfe9f3',
    theme_color: '#dfe9f3',
    categories: ['business', 'productivity', 'utilities'],
    icons: [
      { src: '/app/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/app/icon-512.png', sizes: '512x512', type: 'image/png' },
      // Phones cut this one into their own shape, so its drawing is smaller.
      { src: '/app/icon-cut.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    screenshots: [
      {
        src: '/app/phone-start.png',
        sizes: '824x1464',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Add a PDF, or take photos of the pack',
      },
      {
        src: '/app/phone-result.png',
        sizes: '824x1464',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'See what to fix before you print',
      },
      {
        src: '/app/computer-result.png',
        sizes: '1280x800',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Each problem is marked on the artwork',
      },
    ],
    shortcuts: [
      { name: 'Unit price calculator', url: '/tools/unit-price-calculator' },
      { name: 'Label text size', url: '/tools/label-text-size' },
    ],
  };
}
