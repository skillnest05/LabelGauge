/** A file name that every system accepts, such as "hair-oil-200-ml.docx". */
export function fileNameFor(name: string, extension: string): string {
  const plain = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${plain || 'label-check'}.${extension}`;
}
