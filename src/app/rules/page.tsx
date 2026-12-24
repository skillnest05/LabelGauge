import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDES } from '../../site/guides';

export const metadata: Metadata = {
  title: 'Indian pack label rules explained',
  description:
    'Plain guides to the packaged goods label rules in India: letter size, MRP, unit price, net quantity, dates and addresses, with examples.',
  alternates: { canonical: '/rules' },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>Label rules in plain words</h1>
      <p>
        These guides cover the Legal Metrology (Packaged Commodities) Rules, 2011. Every example is
        checked by the same code that checks your label.
      </p>
      <ul className="rows">
        {GUIDES.map(({ slug, name, answer }) => (
          <li key={slug}>
            <span className="grow">
              <Link href={`/rules/${slug}`} prefetch={false}>
                {name}
              </Link>
              <span>{answer}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
