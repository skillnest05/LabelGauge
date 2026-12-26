import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="wrap">
        <Link className="wordmark" href="/" prefetch={false}>
          <LogoMark />
          LabelGauge
        </Link>
        <nav className="site-nav no-print" aria-label="Main">
          <Link href="/check">Check a label</Link>
          <Link href="/rules" prefetch={false}>
            Label rules
          </Link>
          <Link href="/saved" prefetch={false}>
            Saved checks
          </Link>
        </nav>
      </div>
    </header>
  );
}

/** A letter with its height marked at its side. */
function LogoMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 30 30" aria-hidden="true">
      <rect width="30" height="30" rx="15" fill="#1d2733" />
      <path d="M8 7.5v15M5.5 7.5h5M5.5 22.5h5" stroke="#ffd800" strokeWidth="2.5" fill="none" />
      <path
        d="M13.5 23 17.6 7h2l4.1 16h-3l-.8-3.7h-3.1l-.8 3.7zm3.5-6.1h2.1l-1.1-5.1z"
        fill="#fff"
      />
    </svg>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <p>
          LabelGauge is a checking aid, not legal advice. It covers the Legal Metrology (Packaged
          Commodities) Rules, 2011.
        </p>
        <nav className="site-nav no-print" aria-label="More">
          <Link href="/tools/unit-price-calculator" prefetch={false}>
            Unit price calculator
          </Link>
          <Link href="/tools/label-text-size" prefetch={false}>
            Label text size
          </Link>
          <Link href="/accuracy" prefetch={false}>
            Accuracy
          </Link>
          <Link className="browser-only" href="/install" prefetch={false}>
            Install the app
          </Link>
          <Link href="/privacy" prefetch={false}>
            Privacy
          </Link>
        </nav>
        <p>
          Made by <a href="https://skillnest-beige.vercel.app">SKILLNEST</a>
        </p>
      </div>
    </footer>
  );
}
