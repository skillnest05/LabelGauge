import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter, SiteHeader } from '../components/site-frame';
import { SITE_URL } from '../site/url';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'LabelGauge', template: '%s | LabelGauge' },
  openGraph: { siteName: 'LabelGauge', type: 'website', locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
  description: "Check pack artwork against India's packaged-goods label rules before you print.",
};

export const viewport: Viewport = { themeColor: '#ffe100' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
