// 40 made-up labels for the accuracy figures: 10 correct packs, and 3 altered copies of each.
// The planted mistakes were written down before the first run. Do not change a label or an answer
// to improve the score. Every company, address and number is made up.
//
// `planted` lists the broken rules. `alsoFair` lists rules that one mistake can reasonably break too.
// `absent` lists required details that are really not on the pack, which only its owner can know.

const SHARE = { sans: 0.714, serif: 0.714, narrow: 0.81 };
const FAMILY = {
  sans: 'sans,rupee,hindi',
  serif: 'notoSerif,rupee,hindi',
  narrow: 'condensed,rupee,hindi',
};

/** One line or paragraph. `mm` is the height of its digits, and `css` is for this line only. */
const line = (text, { mm, css = '' } = {}) => ({ text, mm, css });

const bases = [
  {
    id: 'floor-cleaner',
    size: [80, 120],
    mm: 1.7,
    font: 'sans',
    brand: 'Nirjal',
    colour: '#0b6e4f',
    pack: {},
    lines: {
      name: line('Floor Cleaner', { mm: 3 }),
      quantity: line('Net Volume: 975 ml'),
      mrp: line('MRP ₹156.00 (Incl. of all taxes)'),
      price: line('Unit Sale Price: ₹0.16 per ml'),
      date: line('Mfg. Date: 11/2026'),
      maker: line(
        'Manufactured by: Nirjal Hygiene Products Pvt. Ltd., 22 GIDC Estate, Vatva, Ahmedabad, Gujarat 382445',
      ),
      care: line(
        'Customer Care: Nirjal Hygiene Products, 22 GIDC Estate, Vatva, Ahmedabad 382445. Phone: 1800 000 1122. Email: care@nirjal.example.com',
      ),
    },
  },
  {
    id: 'candles',
    size: [80, 50],
    mm: 1.2,
    font: 'serif',
    brand: 'Tarana',
    colour: '#8a1c3b',
    layout: 'columns',
    pack: {},
    lines: {
      name: line('Pillar Candles', { mm: 2 }),
      quantity: line('Net Contents: 6 pieces'),
      mrp: line('M.R.P. Rs. 180.00 inclusive of all taxes'),
      price: line('USP Rs. 30.00 per piece'),
      date: line('Month & Year of Mfg: OCT 2026'),
      maker: line('Mfd by Tarana Crafts, 9 Fort Road, Jaipur, Rajasthan - 302002'),
      care: line(
        'For complaints contact: Tarana Crafts, 9 Fort Road, Jaipur 302002, Tel 0141 000 5566, help@tarana.example.com',
      ),
    },
  },
  {
    id: 'shoe-polish',
    size: [60, 80],
    mm: 1.25,
    font: 'sans',
    brand: 'KADAM',
    colour: '#3b2314',
    pack: { packedByAnotherCompany: true },
    lines: {
      name: line('Shoe Polish', { mm: 2.4 }),
      quantity: line('Net Wt. 40 g'),
      mrp: line('MRP: Rs 84.00 (inclusive of all taxes)'),
      price: line('Rs 2.10 per g'),
      date: line('Manufactured: November 2026'),
      maker: line(
        'Manufactured by: Kadam Chemicals Ltd., Plot 8, Industrial Area, Kanpur, Uttar Pradesh 208012',
      ),
      packer: line('Packed by: Sona Packers, 17 Naini Road, Prayagraj, Uttar Pradesh 211008'),
      care: line(
        'Consumer Care Cell: Kadam Chemicals Ltd., Plot 8, Industrial Area, Kanpur 208012. Ph. 0512 000 7788, feedback@kadam.example.com',
      ),
    },
  },
  {
    id: 'extension-cable',
    size: [150, 110],
    mm: 2.8,
    font: 'narrow',
    brand: 'Urjit',
    colour: '#ffb000',
    pack: {},
    lines: {
      name: line('Copper Cable', { mm: 5 }),
      quantity: line('Net Quantity: 3 m'),
      mrp: line('Max. Retail Price Rs. 450.00 (Incl. of all taxes)'),
      price: line('Unit Price: Rs. 150.00 per m'),
      date: line('Date of Mfg.: 09/2026'),
      maker: line('Manufactured by Urjit Wires LLP, 45 Bhosari MIDC, Pune, Maharashtra 411026'),
      care: line(
        'Consumer care: Urjit Wires LLP, 45 Bhosari MIDC, Pune 411026, 020 0000 3344, support@urjit.example.com',
      ),
    },
  },
  {
    id: 'detergent',
    size: [220, 300],
    mm: 4.4,
    font: 'sans',
    brand: 'Dhavala',
    colour: '#1455c0',
    pack: {},
    lines: {
      name: line('Detergent Powder', { mm: 9 }),
      quantity: line('NET WEIGHT 2.5 kg', { mm: 7 }),
      mrp: line('MRP ₹ 325.00 (incl. of all taxes)'),
      price: line('(₹ 130.00 per kg)'),
      date: line('MFD: 10/2026'),
      maker: line(
        'Mfg. by: Dhavala Soaps Pvt. Ltd., 301 Sector 25, Faridabad, Haryana - 121004, India',
      ),
      care: line(
        'Questions or complaints? Write to the Consumer Cell, Dhavala Soaps Pvt. Ltd., 301 Sector 25, Faridabad 121004, call 1800-000-9090 or email hello@dhavala.example.com',
      ),
    },
  },
  {
    id: 'paint-brush',
    size: [60, 150],
    mm: 1.75,
    font: 'narrow',
    brand: 'Pinak',
    colour: '#d94f04',
    pack: {},
    lines: {
      name: line('Flat Paint Brush 50 mm', { mm: 2.6 }),
      quantity: line('Quantity: 1 N'),
      mrp: line('MRP Rs. 60/- (Incl. of all taxes)'),
      date: line('Mfg: 08/2026'),
      maker: line('Maker: Pinak Tools, 5/2 GT Road, Ludhiana, Punjab 141003'),
      care: line(
        'Customer support: Pinak Tools, 5/2 GT Road, Ludhiana 141003 | 0161 000 2468 | care@pinak.example.com',
      ),
    },
  },
  {
    id: 'desk-lamp',
    size: [160, 130],
    mm: 2.8,
    font: 'sans',
    brand: 'Lumenara',
    colour: '#222222',
    layout: 'columns',
    pack: { imported: true, category: 'electronic' },
    lines: {
      name: line('LED Desk Lamp', { mm: 5 }),
      quantity: line('Net Quantity: 1 Unit'),
      mrp: line('MRP: ₹1,499.00 (Incl. of all taxes)'),
      date: line('Month of Manufacture: 07/2026'),
      origin: line('Country of Origin: Vietnam'),
      maker: line(
        'Imported by: Lumenara India Pvt. Ltd., 6 Mount Road, Chennai, Tamil Nadu 600002',
      ),
      care: line(
        'Consumer Care: Lumenara India Pvt. Ltd., 6 Mount Road, Chennai 600002. Phone 044 0000 1357. Email service@lumenara.example.com',
      ),
    },
  },
  {
    id: 'incense',
    size: [200, 40],
    mm: 1.7,
    font: 'serif',
    brand: 'Sugandhika',
    colour: '#6a1b9a',
    layout: 'columns',
    pack: { special: 'incense-sticks' },
    lines: {
      name: line('Incense Sticks', { mm: 3 }),
      quantity: line('Net Qty: 50 N'),
      mrp: line('MRP ₹60.00 (Incl. of all taxes)'),
      price: line('₹1.20 per N'),
      maker: line('Manufactured by: Sugandhika Works, 88 KR Market, Mysuru, Karnataka 570001'),
      care: line(
        'Customer care: Sugandhika Works, 88 KR Market, Mysuru 570001. Tel: 0821 000 9753. E-mail: info@sugandhika.example.com',
      ),
    },
  },
  {
    id: 'dish-bar-hindi',
    size: [120, 83],
    mm: 1.7,
    font: 'sans',
    brand: 'Ujala',
    colour: '#00695c',
    pack: {},
    lines: {
      name: line('Dishwash Bar', { mm: 3 }),
      quantity: line('शुद्ध मात्रा / Net Quantity: 200 g'),
      mrp: line('अधिकतम खुदरा मूल्य / MRP: ₹20.00 (सभी करों सहित / incl. of all taxes)'),
      price: line('₹0.10 per g'),
      date: line('निर्माण तिथि / Mfg. Date: 11/2026'),
      maker: line('Manufactured by: Ujala Udyog, 12 Patel Nagar, Indore, Madhya Pradesh 452001'),
      care: line(
        'Customer Care: Ujala Udyog, 12 Patel Nagar, Indore 452001. Phone: 0731 000 8642. Email: care@ujala.example.com',
      ),
    },
  },
  {
    id: 'hand-cream',
    size: [60, 160],
    mm: 1.75,
    font: 'serif',
    brand: 'Malaya',
    colour: '#c2185b',
    pack: { category: 'cosmetic' },
    lines: {
      name: line('Hand Cream', { mm: 3 }),
      quantity: line('Net Vol: 75 ml'),
      mrp: line('MRP Rs. 150.00 (incl. of all taxes)'),
      price: line('USP: Rs. 2.00 per ml'),
      date: line('Mfg. Date: 10/2026'),
      maker: line('Mfd. by: Malaya Beauty Care, 31 Lake Road, Kolkata, West Bengal 700029'),
      care: line(
        'Customer Care: Malaya Beauty Care, 31 Lake Road, Kolkata 700029. Phone: 033 0000 4321. Email: hello@malaya.example.com',
      ),
    },
  },
];

const without = (base, name, text) => ({ [name]: line(base.lines[name].text.replace(text, '')) });
const altered = {
  'floor-cleaner': (base) => [
    { lines: { price: line('Unit Sale Price: ₹0.18 per ml') }, planted: ['LG-10'] },
    {
      lines: without(base, 'care', ' Email: care@nirjal.example.com'),
      planted: ['LG-11'],
    },
    { lines: { mrp: line(base.lines.mrp.text, { mm: 1.2 }) }, planted: ['LG-12'] },
  ],
  candles: (base) => [
    {
      lines: { quantity: line('Net Contents: 1 dozen'), price: line('USP Rs. 15.00 per piece') },
      planted: ['LG-06'],
      alsoFair: ['LG-05'],
    },
    { lines: { mrp: line('M.R.P. Rs. 180.00') }, planted: ['LG-09'] },
    { lines: without(base, 'maker', ' - 302002'), planted: ['LG-01'] },
  ],
  'shoe-polish': (base) => [
    { lines: { date: line('Manufactured: March 2027') }, planted: ['LG-08'] },
    {
      lines: {
        quantity: line('Net Wt. 40 g', { css: 'transform:scaleX(.4);transform-origin:0 0' }),
      },
      planted: ['LG-13'],
    },
    { lines: without(base, 'packer', ' 211008'), planted: ['LG-01'] },
  ],
  'extension-cable': () => [
    { lines: { quantity: line('Net Quantity: 300 cm') }, planted: ['LG-05'] },
    { lines: { price: line('Unit Price: Rs. 1.50 per cm') }, planted: ['LG-10'] },
    { beside: 'Flexible and safe', planted: ['LG-14'] },
  ],
  detergent: (base) => [
    { mm: 2.6, planted: ['LG-12'] },
    { lines: { quantity: line('NET WEIGHT 2500 g', { mm: 7 }) }, planted: ['LG-05'] },
    {
      lines: {
        price: line('(₹ 1.30 per kg)'),
        ...without(base, 'care', ' or email hello@dhavala.example.com'),
      },
      planted: ['LG-10', 'LG-11'],
    },
  ],
  'paint-brush': (base) => [
    {
      lines: { care: line('Customer support: Pinak Tools, 5/2 GT Road, Ludhiana 141003') },
      planted: ['LG-11'],
    },
    { without: 'date', absent: ['madeOn'], planted: ['LG-08'] },
    {
      lines: { mrp: line('MRP Rs. 60/-'), date: line(base.lines.date.text, { mm: 1.1 }) },
      planted: ['LG-09', 'LG-12'],
    },
  ],
  'desk-lamp': (base) => [
    { without: 'origin', absent: ['countryOfOrigin'], planted: ['LG-02'] },
    { lines: without(base, 'maker', ' 600002'), planted: ['LG-01'] },
    { without: 'maker', absent: ['importer'], planted: ['LG-01'] },
  ],
  incense: (base) => [
    { lines: { quantity: line('Net Qty: approx. 50 N') }, planted: ['LG-07'] },
    { without: 'price', absent: ['unitPrice'], planted: ['LG-10'] },
    {
      lines: { mrp: line(base.lines.mrp.text, { css: 'color:#d8c34a' }) },
      planted: ['LG-15'],
    },
  ],
  'dish-bar-hindi': () => [
    { lines: { price: line('₹0.12 per g') }, planted: ['LG-10'] },
    { below: 'For steel, glass and plastic', planted: ['LG-14'] },
    {
      lines: { quantity: line('शुद्ध मात्रा / Net Quantity: 200 g when packed') },
      planted: ['LG-07'],
    },
  ],
  'hand-cream': (base) => [
    {
      pack: { packedOn: '2026-09-10' },
      lines: { date: line('Mfg. Date: 08/2026') },
      absent: ['originDot'],
      planted: ['LG-17'],
    },
    { lines: { quantity: line(base.lines.quantity.text, { mm: 1 }) }, planted: ['LG-12'] },
    {
      lines: { quantity: line('Net Vol: 0.075 L'), mrp: line('MRP Rs. 150.00') },
      planted: ['LG-05', 'LG-09'],
    },
  ],
};

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Draws one label. The quantity stands alone, unless the mistake is text that is too close. */
function draw({ size, mm, font, brand, colour, layout = 'stack', lines, beside, below }) {
  const [width, height] = size;
  const share = SHARE[font];
  const html = (name) => {
    const item = lines[name];
    if (!item) return '';
    const sizeMm = (item.mm ?? mm) / share;
    const space =
      name === 'quantity' ? `margin:${sizeMm * 1.3}mm 0` : `margin:0 0 ${sizeMm * 0.45}mm`;
    const text = `<p style="font-size:${sizeMm}mm;${space};${item.css}">${escape(item.text)}`;
    if (name !== 'quantity') return `${text}</p>`;
    const near = beside ? `<span style="margin-left:1mm">${beside}</span>` : '';
    const under = below
      ? `<p style="font-size:${sizeMm}mm;margin:${-sizeMm * 1.35}mm 0 ${sizeMm}mm">${below}</p>`
      : '';
    return `${text}${near}</p>${under}`;
  };
  const edge = Math.min(width, height) * 0.06;
  const title = `<div style="background:${colour};color:#fff;padding:${edge}mm;font-size:${Math.min(width / 7, height / 5)}mm;line-height:1">${brand}</div>`;
  const front = `${html('name')}${html('quantity')}`;
  const rest = ['mrp', 'price', 'date', 'origin', 'maker', 'packer', 'care'].map(html).join('');
  const body =
    layout === 'columns'
      ? `<div style="display:grid;grid-template-columns:2fr 3fr;gap:${mm * 4}mm"><div>${front}</div><div>${rest}</div></div>`
      : front + rest;
  return `<section style="width:${width}mm;height:${height}mm;font-family:${FAMILY[font]}">${title}<div style="padding:${edge}mm">${body}</div></section>`;
}

export const labels = bases.flatMap((base) => {
  const clean = { ...base, planted: [] };
  const copies = altered[base.id](base).map((change, i) => {
    const lines = { ...base.lines, ...change.lines };
    if (change.without) lines[change.without] = undefined;
    const pack = { ...base.pack, ...change.pack };
    return { ...base, ...change, lines, pack, id: `${base.id}-${i + 1}` };
  });
  return [clean, ...copies].map((label) => ({
    id: label.id,
    size: label.size,
    pack: label.pack,
    planted: label.planted,
    alsoFair: label.alsoFair ?? [],
    absent: label.absent ?? [],
    html: draw(label),
  }));
});
