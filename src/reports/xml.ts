export const XML_START = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const NAMES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Makes text safe inside XML. Characters that XML cannot hold are left out. */
export function xml(text: string): string {
  return (
    text
      // Half of a letter outside the basic set, which cannot be written as UTF-8.
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
      .replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/[&<>"]/g, (sign) => NAMES[sign] as string)
  );
}

const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
export const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Says which part belongs to which, by a name such as "rId1". */
export function relationships(items: readonly { id: string; type: string; target: string }[]) {
  return `${XML_START}<Relationships xmlns="${PACKAGE}/relationships">${items
    .map(({ id, type, target }) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`)
    .join('')}</Relationships>`;
}

export function contentTypes(parts: readonly [path: string, type: string][], extra = '') {
  return `${XML_START}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${extra}${parts
    .map(([path, type]) => `<Override PartName="${path}" ContentType="${type}"/>`)
    .join('')}</Types>`;
}
