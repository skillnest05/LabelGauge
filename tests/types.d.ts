/** The address of a file, provided by the test server. */
declare module '*?url' {
  const url: string;
  export default url;
}

interface ImportMeta {
  /** Vite's way to list files. */
  glob(
    pattern: string,
    options: { query: string; import: string; eager: true },
  ): Record<string, unknown>;
}
