import type { Metadata } from 'next';
import { Link } from '../../../components/link';
import { notFound } from 'next/navigation';
import { formatDate } from '../../../components/dates';
import { JsonLd } from '../../../components/site/json-ld';
import styles from '../../../components/site/site.module.css';
import { Verdict } from '../../../components/site/verdict';
import { RULES } from '../../../core/rules';
import { CHECKED_ON, DOT_SOURCE, GUIDES, resultOfExample, SOURCE } from '../../../site/guides';
import { SITE_URL } from '../../../site/url';

type Props = { params: Promise<{ topic: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map(({ slug }) => ({ topic: slug }));

const guideFor = async ({ params }: Props) => {
  const { topic } = await params;
  return GUIDES.find(({ slug }) => slug === topic);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const guide = await guideFor(props);
  if (!guide) return {};
  const { title, description, slug } = guide;
  return {
    title,
    description,
    alternates: { canonical: `/rules/${slug}` },
    openGraph: {
      siteName: 'LabelGauge',
      type: 'article',
      locale: 'en_IN',
      images: [{ url: `/social/${slug}.png`, width: 1200, height: 630, alt: title }],
    },
  };
}

export default async function Page(props: Props) {
  const guide = await guideFor(props);
  if (!guide) notFound();
  const { slug, name, title, description, answer, points, examples, note, tool, rules } = guide;
  const url = `${SITE_URL}/rules/${slug}`;
  return (
    <article className="wrap narrow stack page">
      <JsonLd
        data={{
          '@graph': [
            {
              '@type': 'TechArticle',
              headline: title,
              description,
              url,
              dateModified: CHECKED_ON,
              inLanguage: 'en-IN',
              author: {
                '@type': 'Organization',
                name: 'SKILLNEST',
                url: 'https://skillnest-beige.vercel.app',
              },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                {
                  '@type': 'ListItem',
                  position: 1,
                  name: 'Label rules',
                  item: `${SITE_URL}/rules`,
                },
                { '@type': 'ListItem', position: 2, name, item: url },
              ],
            },
          ],
        }}
      />
      <p className="no-print">
        <Link href="/rules">All label rules</Link>
      </p>
      <h1>{title}</h1>
      <p className={styles.answer}>{answer}</p>
      <ul className={styles.bullets}>
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>

      <section className="stack section" aria-labelledby="examples">
        <h2 id="examples">Examples</h2>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{slug === 'online-listings' ? 'On the page' : 'On the pack'}</th>
                <th scope="col">What LabelGauge says</th>
              </tr>
            </thead>
            <tbody>
              {examples.map((example) => {
                const { verdict, message, expected } = resultOfExample(example);
                return (
                  <tr key={example.label}>
                    <th scope="row">{example.label}</th>
                    <td>
                      <Verdict verdict={verdict} /> {message}
                      {verdict === 'fail' && expected && ` Needed: ${expected}.`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {note && (
        <section className="stack section">
          <h2>Good to know</h2>
          <p>{note}</p>
        </section>
      )}

      <section className="stack section">
        <h2>The rule itself</h2>
        <ul className={styles.bullets}>
          {rules.map((id) => {
            const rule = RULES.find((item) => item.id === id);
            return (
              <li key={id}>
                {rule?.title}: {rule?.clause}
                {rule?.effectiveTo && `, until ${formatDate(rule.effectiveTo)}`}
              </li>
            );
          })}
        </ul>
        <p>
          Source: <a href={SOURCE.href}>{SOURCE.label}</a>
          {slug === 'cosmetics-dot' && (
            <>
              {' '}
              and <a href={DOT_SOURCE.href}>{DOT_SOURCE.label}</a>
            </>
          )}
          . Later changes come from published notices. Last compared on {formatDate(CHECKED_ON)}.
          This is a plain summary, not legal advice.
        </p>
      </section>
      <div className="actions no-print">
        <Link className="button primary" href="/check">
          Check a label
        </Link>
        {tool && (
          <Link className="button" href={tool.href}>
            {tool.label}
          </Link>
        )}
      </div>
    </article>
  );
}
