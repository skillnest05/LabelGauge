/** One file in an archive. */
export interface ZipEntry {
  path: string;
  data: string | Uint8Array;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 1 January 1980, the first day a zip file can name. The same content always gives the same file. */
const DOS_DATE = 0x21;
const UTF8_NAMES = 0x800;

/**
 * Puts files into a zip archive without compressing them. Word and Excel files are zip archives, and
 * the photos inside are compressed already.
 */
export function zip(entries: readonly ZipEntry[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const files = entries.map(({ path, data }) => {
    const content = typeof data === 'string' ? encoder.encode(data) : data;
    return { name: encoder.encode(path), content, crc: crc32(content) };
  });
  const size = files.reduce(
    (total, { name, content }) => total + 30 + 46 + 2 * name.length + content.length,
    22,
  );
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;
  const numbers = (...values: [bytes: 2 | 4, value: number][]) => {
    for (const [width, value] of values) {
      if (width === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
      at += width;
    }
  };
  const put = (data: Uint8Array) => {
    bytes.set(data, at);
    at += data.length;
  };
  /** The part that the header of a file and its line in the directory share. */
  const describe = ({ name, content, crc }: (typeof files)[number]) =>
    numbers(
      [2, 20],
      [2, UTF8_NAMES],
      [2, 0],
      [2, 0],
      [2, DOS_DATE],
      [4, crc],
      [4, content.length],
      [4, content.length],
      [2, name.length],
      [2, 0],
    );

  const starts = files.map((file) => {
    const start = at;
    numbers([4, 0x04034b50]);
    describe(file);
    put(file.name);
    put(file.content);
    return start;
  });
  const directory = at;
  for (const [i, file] of files.entries()) {
    numbers([4, 0x02014b50], [2, 20]);
    describe(file);
    numbers([2, 0], [2, 0], [2, 0], [4, 0], [4, starts[i] as number]);
    put(file.name);
  }
  const directorySize = at - directory;
  numbers(
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, files.length],
    [2, files.length],
    [4, directorySize],
    [4, directory],
    [2, 0],
  );
  return bytes;
}
