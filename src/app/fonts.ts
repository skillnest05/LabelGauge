import localFont from 'next/font/local';

// Loaded this way, the browser asks for the font at once. When it found it in the styles, it had to
// lay out each page twice: first with another font, and again when this one arrived.
const text = localFont({
  src: '../../node_modules/@fontsource-variable/geologica/files/geologica-latin-wght-normal.woff2',
  variable: '--text',
  weight: '100 900',
  fallback: ['Segoe UI', 'Nirmala UI', 'sans-serif'],
});

export const fonts = text.variable;
