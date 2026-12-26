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

/** A printer's registration mark, with the letter height marked at its side. */
function LogoMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
      <path d="M0 0h30v30H0z" />
      <path d="M7 5v20M4 5h6M4 25h6" stroke="#ffe100" strokeWidth="2.5" fill="none" />
      <path d="M14 25 19 5h2l5 20h-3.6l-1-4.6h-3.8l-1 4.6zm4.2-7.6h2.6L19.5 11z" fill="#fff" />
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
