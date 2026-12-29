'use client';

import { Link } from './link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

const PAGES = [
  { href: '/check', name: 'Check a label' },
  { href: '/rules', name: 'Rules' },
  { href: '/saved', name: 'Saved checks' },
  { href: '/inspections', name: 'Inspections', also: ['/dashboard', '/team'] },
];

/** The same width as in globals.css. */
const WIDE = '(min-width: 44rem)';

/**
 * The main links: a row on wide screens, and a menu behind a button on phones. The browser opens and
 * closes the menu itself, so it works before this code has loaded.
 */
export function SiteMenu() {
  const path = usePathname();
  const menu = useRef<HTMLElement>(null);
  const close = () => menu.current?.hidePopover();

  // A phone turned on its side may be wide enough for the row.
  useEffect(() => {
    const wide = matchMedia(WIDE);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  return (
    <>
      <button
        className="menu-button no-print"
        type="button"
        aria-label="Menu"
        popoverTarget="site-menu"
      >
        <svg width="26" height="26" viewBox="0 0 20 20" aria-hidden="true">
          <path className="menu-top" d="M3 7h14" />
          <path className="menu-bottom" d="M3 13h14" />
        </svg>
      </button>
      <nav
        className="site-nav main-nav no-print"
        id="site-menu"
        aria-label="Main"
        popover="auto"
        ref={menu}
      >
        {PAGES.map(({ href, name, also = [] }) => {
          const isHere = [href, ...also].some((at) => path === at || path.startsWith(`${at}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? 'page' : isHere ? 'true' : undefined}
              onClick={close}
            >
              {name}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
