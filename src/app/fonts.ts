import localFont from 'next/font/local';

// Loaded this way, the browser asks for the fonts at once. When it found them in the styles, it had
// to lay out each page twice: first with another font, and again when these arrived.
const display = localFont({
  src: '../../node_modules/@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2',
  variable: '--display',
  weight: '100 900',
  declarations: [{ prop: 'font-stretch', value: '50% 150%' }],
  fallback: ['Arial Black', 'sans-serif'],
});
const text = localFont({
  src: '../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2',
  variable: '--text',
  weight: '200 800',
  fallback: ['Segoe UI', 'Nirmala UI', 'sans-serif'],
});

export const fonts = `${display.variable} ${text.variable}`;
