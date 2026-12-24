// Small helpers for drawing test labels. Positions and sizes are in millimetres.
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replaceAll('\n', '<br>');

/** One line of text. */
export const t = (x, y, size, text, css = '') =>
  `<div style="left:${x}mm;top:${y}mm;font-size:${size}mm;white-space:pre;${css}">${escape(text)}</div>`;

/** A paragraph that wraps at a width. */
export const p = (x, y, width, size, text, css = '') =>
  `<div style="left:${x}mm;top:${y}mm;width:${width}mm;font-size:${size}mm;${css}">${escape(text)}</div>`;

/** Captions and values in columns. `widths` are the column widths. */
export const table = (x, y, size, widths, rows, css = '') =>
  rows
    .flatMap((row, r) =>
      row.map((cell, c) => {
        const left = x + widths.slice(0, c).reduce((sum, width) => sum + width, 0);
        return t(left, y + r * size * 1.5, size, cell, css);
      }),
    )
    .join('');

export const block = (x, y, width, height, colour) =>
  `<div style="left:${x}mm;top:${y}mm;width:${width}mm;height:${height}mm;background:${colour}"></div>`;

export const BOLD = 'font-family:sansBold,rupeeBold,hindiBold;';
export const SERIF = 'font-family:notoSerif,rupee,hindi;';
export const NARROW = 'font-family:condensed,rupee,hindi;';
export const WHITE = 'color:#fff;';

// Short ways to write the expected answers.
export const mass = (grams, unitShown = 'g') => qty('mass', grams, unitShown);
export const volume = (ml, unitShown = 'ml') => qty('volume', ml, unitShown);
export const length = (cm, unitShown = 'cm') => qty('length', cm, unitShown);
export const count = (pieces, unitShown = 'piece') => qty('count', pieces, unitShown);
const qty = (kind, amount, unitShown) => ({
  kind,
  amountMilli: Math.round(amount * 1000),
  unitShown,
});
export const mrp = (rupees, saysInclusiveOfAllTaxes = true) => ({
  paise: Math.round(rupees * 100),
  saysInclusiveOfAllTaxes,
});
export const per = (rupees, unit) => ({ paise: Math.round(rupees * 100), per: unit });
export const date = (month, year) => ({ month, year });
export const party = (name, address) => ({ name, address });
export const care = (name, address, phone, email) => ({ name, address, phone, email });
export const named = (text) => ({ text });
