import type { Metadata } from 'next';
import { Link } from '../../../components/link';
import { JsonLd } from '../../../components/site/json-ld';
import { UnitPriceTool } from '../../../components/site/unit-price-tool';
import { SITE_URL } from '../../../site/url';

const PATH = '/tools/unit-price-calculator';
const DESCRIPTION =
  'Work out the unit sale price for an Indian pack from its MRP and net quantity. Gives the right unit and rounding under rule 6(11).';

export const metadata: Metadata = {
  title: 'Unit sale price calculator for packs',
  description: DESCRIPTION,
  alternates: { canonical: PATH },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <JsonLd
        data={{
          '@type': 'WebApplication',
          name: 'Unit sale price calculator',
          url: `${SITE_URL}${PATH}`,
          description: DESCRIPTION,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Any modern web browser',
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR' },
        }}
      />
      <h1>Unit sale price calculator</h1>
      <p>Enter the MRP and net quantity to get the unit price to print on the pack.</p>
      <UnitPriceTool />
      <section className="stack section">
        <h2>How it is worked out</h2>
        <p>
          The MRP is divided by the net quantity and rounded to the nearest paisa. Below 1 kg, 1
          litre or 1 metre the price is per gram, ml or cm. Above that it is per kg, litre or metre.
          Things sold by number need a price for each piece.
        </p>
        <p>
          <Link href="/rules/unit-price">Read the unit price rule with examples</Link>
        </p>
        <p>
          <Link href="/check">Check the whole label</Link>
        </p>
      </section>
    </div>
  );
}
