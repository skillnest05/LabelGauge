export const MAX_LISTING_TEXT = 20_000;

/** Shopping sites put invisible direction marks around the colon in "Manufacturer : Name". */
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

/** The lines of a listing. Copied table cells come apart with tabs, which become a colon. */
export function listingLines(text: string, most = MAX_LISTING_TEXT): string[] {
  return text
    .slice(0, most)
    .replace(INVISIBLE, '')
    .split(/\r\n|\r|\n/)
    .map((line) =>
      line
        .replace(/^\s*[•●▪‣·*]\s*/, '')
        .replace(/\s*:?\s*\t+\s*:?\s*/, ': ')
        .replace(/\s+/g, ' ')
        .replace(/ : /, ': ')
        .replace(/^: |: $/g, '')
        .trim(),
    );
}
