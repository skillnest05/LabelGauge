import type { Metadata } from 'next';
import { Link } from '../../../components/link';
import { JsonLd } from '../../../components/site/json-ld';
import { TextSizeTool } from '../../../components/site/text-size-tool';
import { SITE_URL } from '../../../site/url';

const PATH = '/tools/label-text-size';
const DESCRIPTION =
  'Enter your pack size to get the minimum letter height in mm and the font size in points for an Indian label, under rule 7(2).';

export const metadata: Metadata = {
  title: 'Minimum label text size in mm and pt',
  description: DESCRIPTION,
  alternates: { canonical: PATH },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <JsonLd
        data={{
          '@type': 'WebApplication',
          name: 'Label text size calculator',
          url: `${SITE_URL}${PATH}`,
          description: DESCRIPTION,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Any modern web browser',
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR' },
        }}
      />
      <h1>How small can label text be?</h1>
      <p>Enter the size of your pack to get the smallest letters allowed on it.</p>
      <TextSizeTool />
      <section className="stack section">
        <h2>Why points are not enough</h2>
        <p>
          The rule sets the height of the printed letter in millimetres. A font size also includes
          the space above and below the letters, and each font uses that space differently. The
          sizes here come from measuring the regular weight of each font, plus 0.03 mm for measuring
          error.
        </p>
        <p>
          The rule says “any numeral and letter” but not how to measure small letters. The last
          column is the careful choice.
        </p>
        <p>
          <Link href="/rules/letter-size">Read the letter size rule with examples</Link>
        </p>
        <p>
          <Link href="/check">Measure the letters in your artwork</Link>
        </p>
      </section>
    </div>
  );
}
