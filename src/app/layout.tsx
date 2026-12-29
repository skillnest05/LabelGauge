import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppUpdates } from '../components/app/app-updates';
import { KEEP_INSTALL_PROMPT } from '../components/app/installed';
import { SiteFooter, SiteHeader } from '../components/site-frame';
import { WaitingBar } from '../components/waiting';
import { SITE_URL } from '../site/url';
import { fonts } from './fonts';
import './globals.css';
// Every page shares one set of styles. Styles of their own would be loaded ahead with each link, and
// the browser warns about those when the link is not used.
import '../components/checker/checker.module.css';
import '../components/site/site.module.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'LabelGauge', template: '%s | LabelGauge' },
  openGraph: { siteName: 'LabelGauge', type: 'website', locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
  description:
    "Check pack artwork, packs and online listings against India's packaged goods label rules.",
  appleWebApp: { capable: true, title: 'LabelGauge' },
};

export const viewport: Viewport = { themeColor: '#dfe9f3' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={fonts}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: KEEP_INSTALL_PROMPT }} />
        <SiteHeader />
        <WaitingBar />
        <AppUpdates />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
