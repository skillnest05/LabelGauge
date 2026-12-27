// Labels kept aside to score the finished detail finder. Written before the finder.
// Do not tune the finder to these. Every company, address and number is made up.
import * as d from './draw.mjs';
const { t, p, table, block, BOLD, SERIF, NARROW, WHITE } = d;

export default [
  {
    id: 'captions-above-values',
    pages: [
      t(10, 8, 10, 'Orbita', BOLD) +
        t(10, 22, 4, 'Kitchen Sponge') +
        table(
          10,
          34,
          2.6,
          [34, 34, 34],
          [
            ['Net Quantity', 'M.R.P.', 'Month of Mfg.'],
            ['3 N', 'Rs. 75.00', '09/2026'],
            ['', '(Incl. of all taxes)', ''],
          ],
        ) +
        t(10, 48, 2.6, 'Unit sale price Rs. 25.00/N') +
        p(
          10,
          56,
          100,
          2.4,
          'Mfd. by: Orbita Home Solutions, 7/8 Peenya 2nd Stage, Bengaluru 560058, Karnataka',
        ) +
        p(
          10,
          64,
          100,
          2.4,
          'In case of complaints, contact Consumer Care Manager at the above address, phone 080-0000 7878 or email care@orbita.example.com',
        ),
    ],
    facts: {
      commonName: d.named('Kitchen Sponge'),
      netQuantity: d.count(3),
      mrp: d.mrp(75),
      unitPrice: d.per(25, 'piece'),
      madeOn: d.date(9, 2026),
      maker: d.party('Orbita Home Solutions', '7/8 Peenya 2nd Stage, Bengaluru 560058, Karnataka'),
      consumerCare: d.care(
        'Consumer Care Manager',
        '7/8 Peenya 2nd Stage, Bengaluru 560058, Karnataka',
        '080-0000 7878',
        'care@orbita.example.com',
      ),
    },
  },
  {
    id: 'shampoo-bottle',
    pages: [
      block(0, 0, 120, 90, '#3c1361') +
        t(12, 14, 13, 'Kesha', SERIF + WHITE) +
        t(12, 34, 4.5, 'Anti-Dandruff Shampoo', SERIF + WHITE) +
        t(12, 74, 4, 'Net Vol. 340 ml', WHITE),
      p(
        6,
        6,
        50,
        2.2,
        'Ingredients: Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Perfume.\nHow to use: Apply to wet hair, lather and rinse.',
      ) +
        p(
          62,
          6,
          52,
          2.2,
          'Manufactured by: Kesha Personal Products Pvt. Ltd. (Unit II), Plot 55, IMT Manesar, Gurugram, Haryana - 122052. Mfg. Lic. No.: HR/COS/0155\nMarketed by: Kesha Beauty Ltd., 2nd Floor, Park Street, Kolkata 700016',
        ) +
        table(
          6,
          40,
          2.2,
          [26, 30],
          [
            ['B. No.', 'KS340A'],
            ['MFD.', '10/2026'],
            ['USE BEFORE', '09/2029'],
            ['M.R.P. ₹', '289.00'],
            ['', 'Incl. of all taxes'],
            ['U.S.P. ₹', '0.85/ml'],
          ],
        ) +
        p(
          62,
          40,
          52,
          2.2,
          'Consumer queries: Write to Manager - Consumer Services, Kesha Beauty Ltd., 2nd Floor, Park Street, Kolkata 700016 or call toll free 1800 000 3400 (Mon-Sat, 10 am to 6 pm) or email consumer@kesha.example.com',
        ),
    ],
    facts: {
      bestBefore: d.named('USE BEFORE 09/2029'),
      commonName: d.named('Anti-Dandruff Shampoo'),
      netQuantity: d.volume(340),
      mrp: d.mrp(289),
      unitPrice: d.per(0.85, 'ml'),
      madeOn: d.date(10, 2026),
      maker: d.party(
        'Kesha Personal Products Pvt. Ltd. (Unit II)',
        'Plot 55, IMT Manesar, Gurugram, Haryana - 122052',
      ),
      consumerCare: d.care(
        'Manager - Consumer Services',
        'Kesha Beauty Ltd., 2nd Floor, Park Street, Kolkata 700016',
        '1800 000 3400',
        'consumer@kesha.example.com',
      ),
    },
  },
  {
    id: 'imported-headphones',
    pages: [
      p(
        8,
        6,
        100,
        2.4,
        'Product: Wireless Headphones\nModel: WH-220\nMade in Vietnam\nNet Contents: 1 Unit (Headphones, Cable, Manual)\nMRP Rs. 4,999/- (inclusive of all taxes)\nDate of Import: 08/2026\nManufacturer: Sonavi Electronics Vietnam Co. Ltd, Lot 9, Bac Ninh, Vietnam\nImported & Marketed by: Sonavi India Private Limited, Tower B, Cyber Park, Sector 39, Gurugram, Haryana 122001\nCustomer Care Executive: Sonavi India Private Limited, Tower B, Cyber Park, Sector 39, Gurugram, Haryana 122001\nHelpline: 1800-000-7667 | support@sonavi.example.com',
      ),
    ],
    facts: {
      commonName: d.named('Wireless Headphones'),
      countryOfOrigin: d.named('Vietnam'),
      netQuantity: d.count(1),
      mrp: d.mrp(4999),
      madeOn: d.date(8, 2026),
      maker: d.party('Sonavi Electronics Vietnam Co. Ltd', 'Lot 9, Bac Ninh, Vietnam'),
      importer: d.party(
        'Sonavi India Private Limited',
        'Tower B, Cyber Park, Sector 39, Gurugram, Haryana 122001',
      ),
      consumerCare: d.care(
        'Customer Care Executive',
        'Sonavi India Private Limited, Tower B, Cyber Park, Sector 39, Gurugram, Haryana 122001',
        '1800-000-7667',
        'support@sonavi.example.com',
      ),
    },
  },
  {
    id: 'hindi-table',
    pages: [
      t(8, 6, 10, 'सरिता', BOLD) +
        t(8, 21, 4.5, 'नहाने का साबुन') +
        table(
          8,
          32,
          2.8,
          [38, 60],
          [
            ['कुल शुद्ध वजन', '७५ ग्रा.'],
            ['एम.आर.पी.', 'रु. ३५.०० (सभी कर सहित)'],
            ['प्रति ग्राम मूल्य', 'रु. ०.४७'],
            ['पैकिंग की तारीख', 'सितंबर २०२६'],
            ['निर्माता', 'सरिता सोप वर्क्स, २४ गांधी मार्ग, कानपुर, उत्तर प्रदेश २०८००१'],
            ['उपभोक्ता सेवा', '०५१२ ००० २४२४, sarita@example.in'],
          ],
        ),
    ],
    facts: {
      commonName: d.named('नहाने का साबुन'),
      netQuantity: d.mass(75),
      mrp: d.mrp(35),
      unitPrice: d.per(0.47, 'g'),
      madeOn: d.date(9, 2026),
      maker: d.party('सरिता सोप वर्क्स', '२४ गांधी मार्ग, कानपुर, उत्तर प्रदेश २०८००१'),
      consumerCare: d.care('उपभोक्ता सेवा', '', '०५१२ ००० २४२४', 'sarita@example.in'),
    },
  },
  {
    id: 'pipe-separated-strip',
    pages: [
      t(6, 8, 9, 'TUFFSTRIP', BOLD) +
        t(6, 21, 4, 'Extension Board') +
        t(
          6,
          34,
          2.1,
          'Net Qty: 1 U | MRP: ₹649.00 incl. of all taxes | Mfg: 07/26 | Batch: TS-77',
        ) +
        t(
          6,
          39,
          2.1,
          'Mfr: Tuffstrip Electricals Pvt Ltd | 31 SIDCO Estate, Ambattur, Chennai, Tamil Nadu 600098',
        ) +
        t(6, 44, 2.1, 'Customer Care | Tel: 044 0000 3131 | Email: service@tuffstrip.example.com') +
        t(6, 52, 2.1, 'Rating: 10 A, 250 V~ | Cord: 2 m | IS 1293 | R-41000000'),
    ],
    facts: {
      commonName: d.named('Extension Board'),
      netQuantity: d.count(1),
      mrp: d.mrp(649),
      madeOn: d.date(7, 2026),
      maker: d.party(
        'Tuffstrip Electricals Pvt Ltd',
        '31 SIDCO Estate, Ambattur, Chennai, Tamil Nadu 600098',
      ),
      consumerCare: d.care('Customer Care', '', '044 0000 3131', 'service@tuffstrip.example.com'),
    },
  },
  {
    id: 'wrong-unit-price-basis',
    pages: [
      t(8, 6, 9, 'Chamak', BOLD) +
        t(8, 19, 4, 'Metal Polish Paste') +
        t(8, 32, 2.6, 'Net wt: 150g') +
        t(8, 37, 2.6, 'Maximum retail price Rs 75 (inclusive of all taxes)') +
        t(8, 42, 2.6, 'Price per 100 g: Rs 50') +
        t(8, 47, 2.6, 'Manufacturing date: 21/06/2026') +
        t(8, 54, 2.6, 'Made by Chamak Polishes, Gali No. 4, Moradabad, UP 244001') +
        t(8, 60, 2.6, 'Complaints: Ph 0591 000 6464, chamak@example.com'),
    ],
    facts: {
      commonName: d.named('Metal Polish Paste'),
      netQuantity: d.mass(150),
      mrp: d.mrp(75),
      unitPrice: d.per(50, 'other'),
      madeOn: d.date(6, 2026),
      maker: d.party('Chamak Polishes', 'Gali No. 4, Moradabad, UP 244001'),
      consumerCare: d.care('', '', '0591 000 6464', 'chamak@example.com'),
    },
  },
  {
    id: 'two-price-columns',
    scrambled: true,
    pages: [
      t(8, 6, 9, 'Verdant', SERIF) +
        t(8, 19, 4, 'Organic Fertiliser', SERIF) +
        t(8, 30, 2.4, 'NET QUANTITY') +
        t(40, 30, 2.4, '1.5 kg') +
        t(8, 35, 2.4, 'MRP (inclusive of all taxes)') +
        t(48, 35, 2.4, '₹ 240.00') +
        t(8, 40, 2.4, 'UNIT SALE PRICE') +
        t(40, 40, 2.4, '₹ 160.00 / kg') +
        t(8, 45, 2.4, 'PACKING DATE') +
        t(40, 45, 2.4, '02 Oct 2026') +
        t(8, 50, 2.4, 'EXPIRY DATE') +
        t(40, 50, 2.4, '01 Oct 2028') +
        p(
          66,
          28,
          48,
          2.2,
          'PACKED BY\nVerdant Agro Inputs\nGat No. 112, Chakan\nPune, Maharashtra 410501',
        ) +
        p(
          66,
          48,
          48,
          2.2,
          'CUSTOMER CARE\nVerdant Agro Inputs\nGat No. 112, Chakan\nPune, Maharashtra 410501\n+91 90000 01120\ncare@verdant.example.in',
        ),
    ],
    facts: {
      bestBefore: d.named('EXPIRY DATE 01 Oct 2028'),
      commonName: d.named('Organic Fertiliser'),
      netQuantity: d.mass(1500, 'kg'),
      mrp: d.mrp(240),
      unitPrice: d.per(160, 'kg'),
      madeOn: d.date(10, 2026),
      packer: d.party('Verdant Agro Inputs', 'Gat No. 112, Chakan Pune, Maharashtra 410501'),
      consumerCare: d.care(
        'CUSTOMER CARE',
        'Verdant Agro Inputs Gat No. 112, Chakan Pune, Maharashtra 410501',
        '+91 90000 01120',
        'care@verdant.example.in',
      ),
    },
  },
  {
    id: 'see-bottom-for-price',
    pages: [
      t(8, 8, 10, 'Pavitra', BOLD) +
        t(8, 22, 4, 'Incense Cones') +
        t(8, 32, 3, 'Net Quantity: 40 N') +
        p(8, 44, 60, 2.2, 'For MRP, batch no. and month of manufacture see bottom of pack.') +
        p(
          8,
          54,
          100,
          2.2,
          'Manufactured by: Pavitra Fragrances, 19 Temple Street, Madurai, Tamil Nadu 625001. Consumer Care Officer: 0452-000-9191, cones@pavitra.example.com',
        ),
      t(20, 20, 3, 'BATCH PF40') +
        t(20, 26, 3, 'MFG AUG 26') +
        t(20, 32, 3, 'MRP ₹45.00') +
        t(20, 38, 2.4, 'INCL. OF ALL TAXES') +
        t(20, 44, 3, '₹1.13/N'),
    ],
    facts: {
      commonName: d.named('Incense Cones'),
      netQuantity: d.count(40),
      mrp: d.mrp(45),
      unitPrice: d.per(1.13, 'piece'),
      madeOn: d.date(8, 2026),
      maker: d.party('Pavitra Fragrances', '19 Temple Street, Madurai, Tamil Nadu 625001'),
      consumerCare: d.care(
        'Consumer Care Officer',
        '',
        '0452-000-9191',
        'cones@pavitra.example.com',
      ),
    },
  },
  {
    id: 'price-drop-offer',
    pages: [
      t(8, 6, 9, 'Nirmal', BOLD) +
        t(8, 19, 4, 'Liquid Handwash') +
        block(66, 5, 48, 18, '#c8102e') +
        t(69, 7, 3, 'BUY 2 GET 1 FREE', BOLD + WHITE) +
        t(69, 13, 3, 'Worth Rs 99', WHITE) +
        t(8, 32, 2.6, 'NET CONTENT 750 mL') +
        t(8, 38, 2.6, 'Old MRP Rs 120.00') +
        t(8, 43, 2.6, 'New MRP Rs 99.00 (inclusive of all taxes)') +
        t(8, 48, 2.6, 'USP: Rs 0.13 per mL') +
        t(8, 53, 2.6, 'PKD 11 2026') +
        p(
          8,
          60,
          104,
          2.3,
          'Mfd by: Nirmal Hygiene Pvt. Ltd., SP-14, RIICO Industrial Area, Bhiwadi, Rajasthan 301019. Customer care cell: write to the address given above, or call 01493-000-515 / nirmal@example.com',
        ),
    ],
    facts: {
      commonName: d.named('Liquid Handwash'),
      netQuantity: d.volume(750),
      mrp: d.mrp(99),
      unitPrice: d.per(0.13, 'ml'),
      madeOn: d.date(11, 2026),
      maker: d.party(
        'Nirmal Hygiene Pvt. Ltd.',
        'SP-14, RIICO Industrial Area, Bhiwadi, Rajasthan 301019',
      ),
      consumerCare: d.care(
        'Customer care cell',
        'SP-14, RIICO Industrial Area, Bhiwadi, Rajasthan 301019',
        '01493-000-515',
        'nirmal@example.com',
      ),
    },
  },
  {
    id: 'cable-roll',
    pages: [
      t(8, 6, 9, 'VIDYUT', NARROW) +
        t(8, 19, 4, 'PVC Insulated Wire', NARROW) +
        table(
          8,
          30,
          2.5,
          [44, 60],
          [
            ['Common Name', 'Electric Wire'],
            ['Conductor', '1.5 sq mm Copper'],
            ['Net Length', '90 metres'],
            ['Maximum Retail Price', 'INR 1,980.00 (Inclusive of all Taxes)'],
            ['Unit Sale Price', 'INR 22.00 per metre'],
            ['Month & Year of Manufacture', 'December 2026'],
            ['Name & Address of Manufacturer', 'Vidyut Cables Limited'],
            ['', 'Plot 200, Phase 4, Patalganga, Maharashtra 410220'],
            ['Consumer Care Details', 'Consumer Care Department'],
            ['', 'Ph. 02192 000 200, wires@vidyut.example.com'],
          ],
        ),
    ],
    facts: {
      commonName: d.named('Electric Wire'),
      netQuantity: d.length(9000, 'm'),
      mrp: d.mrp(1980),
      unitPrice: d.per(22, 'm'),
      madeOn: d.date(12, 2026),
      maker: d.party('Vidyut Cables Limited', 'Plot 200, Phase 4, Patalganga, Maharashtra 410220'),
      consumerCare: d.care(
        'Consumer Care Department',
        '',
        '02192 000 200',
        'wires@vidyut.example.com',
      ),
    },
  },
  {
    id: 'biscuits',
    pages: [
      t(10, 12, 13, 'Crumbly', BOLD) +
        t(10, 30, 5, 'Butter Biscuits') +
        t(82, 78, 4, '120 g', BOLD),
      p(
        5,
        5,
        50,
        2,
        'INGREDIENTS: Refined Wheat Flour (Maida), Sugar, Butter (12%), Milk Solids, Raising Agents [INS 503(ii), INS 500(ii)].\nNUTRITION per 100 g: Energy 498 kcal; Protein 7.1 g; Fat 22 g; Sodium 310 mg.',
      ) +
        p(
          60,
          5,
          54,
          2,
          'Mfd. & Pkd. by: Crumbly Bakers (P) Ltd., 66 Hosur Road, Krishnagiri, Tamil Nadu 635126. Lic. No. 10000000000066\nMkt. by: Crumbly Foods India Ltd., 1 MG Road, Bengaluru 560001',
        ) +
        p(
          60,
          28,
          54,
          2,
          'NET WEIGHT: 120 g\nPKD: 01/12/26  USE BY: 30/05/27\nLOT NO: CB1201\nMRP Rs.: 30.00 (INCL. OF ALL TAXES)\nUSP Rs.: 0.25 PER g',
        ) +
        p(
          60,
          52,
          54,
          2,
          'FEEDBACK? Contact our Customer Care Manager at Crumbly Foods India Ltd., 1 MG Road, Bengaluru 560001\nTel.: 1800 000 1201\nEmail: crumbs@example.com',
        ),
    ],
    facts: {
      bestBefore: d.named('USE BY: 30/05/27'),
      commonName: d.named('Butter Biscuits'),
      netQuantity: d.mass(120),
      mrp: d.mrp(30),
      unitPrice: d.per(0.25, 'g'),
      madeOn: d.date(12, 2026),
      maker: d.party('Crumbly Bakers (P) Ltd.', '66 Hosur Road, Krishnagiri, Tamil Nadu 635126'),
      consumerCare: d.care(
        'Customer Care Manager',
        'Crumbly Foods India Ltd., 1 MG Road, Bengaluru 560001',
        '1800 000 1201',
        'crumbs@example.com',
      ),
    },
  },
  {
    id: 'no-consumer-care-no-tax-words',
    pages: [
      t(8, 6, 9, 'Loha', BOLD) +
        t(8, 19, 4, 'Wire Nails') +
        t(8, 30, 2.6, 'Net Weight 500 gm') +
        t(8, 35, 2.6, 'M.R.P. : Rs.95') +
        t(8, 40, 2.6, 'Size 50 mm') +
        t(8, 48, 2.6, 'Mfg. by Loha Udyog, Mandi Gobindgarh, Punjab 147301') +
        t(8, 54, 2.6, 'ISO 9001:2015 Certified'),
    ],
    facts: {
      dimensions: d.named('50 mm'),
      commonName: d.named('Wire Nails'),
      netQuantity: d.mass(500),
      mrp: d.mrp(95, false),
      maker: d.party('Loha Udyog', 'Mandi Gobindgarh, Punjab 147301'),
    },
  },
  {
    id: 'bilingual-stacked',
    pages: [
      t(8, 5, 9, 'Pankhuri', BOLD) +
        t(8, 17, 4, 'Rose Water') +
        t(8, 23, 4, 'गुलाब जल') +
        t(8, 32, 2.4, 'शुद्ध मात्रा') +
        t(8, 35.5, 2.4, 'Net Quantity') +
        t(34, 33, 3.6, '120 ml', BOLD) +
        t(62, 32, 2.4, 'अधिकतम खुदरा मूल्य') +
        t(62, 35.5, 2.4, 'Maximum Retail Price') +
        t(90, 33, 3.6, '₹ 48.00', BOLD) +
        t(62, 40, 2.2, 'सभी करों सहित / Inclusive of all taxes') +
        t(62, 45, 2.4, 'Unit Sale Price: ₹ 0.40 per ml') +
        t(8, 45, 2.4, 'Mfg. Date: OCT. 2026') +
        p(
          8,
          54,
          100,
          2.3,
          'निर्माता / Manufactured by: Pankhuri Naturals, Lalbagh, Kannauj, Uttar Pradesh 209725',
        ) +
        p(
          8,
          62,
          100,
          2.3,
          'ग्राहक सेवा / Customer Care: Pankhuri Naturals, Lalbagh, Kannauj, Uttar Pradesh 209725. Phone: 05694 000 120. Email: rose@pankhuri.example.com',
        ),
    ],
    facts: {
      commonName: d.named('Rose Water'),
      netQuantity: d.volume(120),
      mrp: d.mrp(48),
      unitPrice: d.per(0.4, 'ml'),
      madeOn: d.date(10, 2026),
      maker: d.party('Pankhuri Naturals', 'Lalbagh, Kannauj, Uttar Pradesh 209725'),
      consumerCare: d.care(
        'Customer Care',
        'Pankhuri Naturals, Lalbagh, Kannauj, Uttar Pradesh 209725',
        '05694 000 120',
        'rose@pankhuri.example.com',
      ),
    },
  },
  {
    id: 'combo-count',
    pages: [
      t(8, 6, 9, 'Jyoti', BOLD) +
        t(8, 19, 4, 'Safety Matches') +
        t(8, 30, 2.5, 'Net Qty.: 10 boxes x 40 sticks = 400 Nos.') +
        t(8, 35, 2.5, 'MRP.Rs.20.00 (Incl.of all taxes)') +
        t(8, 40, 2.5, 'Rs.0.05 per No.') +
        t(8, 45, 2.5, 'Mfg.Dt: 09-2026') +
        t(
          8,
          52,
          2.5,
          'Manufactured by: Jyoti Match Works, Sattur Road, Sivakasi - 626 123, Tamil Nadu',
        ) +
        t(
          8,
          58,
          2.5,
          'For complaints: The Proprietor, Jyoti Match Works, Sattur Road, Sivakasi - 626 123',
        ) +
        t(8, 62, 2.5, 'Cell: 90000 04562, jyoti@example.com'),
    ],
    facts: {
      commonName: d.named('Safety Matches'),
      netQuantity: d.count(400),
      mrp: d.mrp(20),
      unitPrice: d.per(0.05, 'piece'),
      madeOn: d.date(9, 2026),
      maker: d.party('Jyoti Match Works', 'Sattur Road, Sivakasi - 626 123, Tamil Nadu'),
      consumerCare: d.care(
        'The Proprietor',
        'Jyoti Match Works, Sattur Road, Sivakasi - 626 123',
        '90000 04562',
        'jyoti@example.com',
      ),
    },
  },
  {
    id: 'turned-tube',
    pages: [
      [
        ['Danta', 9, BOLD],
        ['Toothpaste', 4.5, ''],
        ['Net Wt. 80 g', 3, ''],
        ['MRP Rs. 55.00 incl. of all taxes  USP Rs. 0.69/g', 2.2, ''],
        ['Mfg. 06/26  Exp. 05/28  Batch D806', 2.2, ''],
        ['Mfd. by: Danta Oral Care, 3 Ambernath MIDC, Thane, Maharashtra 421501', 2.2, ''],
        [
          'Consumer care manager, Danta Oral Care, 3 Ambernath MIDC, Thane, Maharashtra 421501',
          1.9,
          '',
        ],
        ['Ph: 0251 000 8055  care@danta.example.com', 2.2, ''],
      ]
        .map(([text, size, css], i) =>
          t(
            20 + i * 9 - (i > 3 ? (i - 3) * 4 : 0),
            86,
            size,
            text,
            `${css}transform:rotate(-90deg);transform-origin:0 0;`,
          ),
        )
        .join(''),
    ],
    facts: {
      bestBefore: d.named('Exp. 05/28'),
      commonName: d.named('Toothpaste'),
      netQuantity: d.mass(80),
      mrp: d.mrp(55),
      unitPrice: d.per(0.69, 'g'),
      madeOn: d.date(6, 2026),
      maker: d.party('Danta Oral Care', '3 Ambernath MIDC, Thane, Maharashtra 421501'),
      consumerCare: d.care(
        'Consumer care manager',
        'Danta Oral Care, 3 Ambernath MIDC, Thane, Maharashtra 421501',
        '0251 000 8055',
        'care@danta.example.com',
      ),
    },
  },
  {
    id: 'origin-usa-toy',
    pages: [
      p(
        8,
        6,
        104,
        2.5,
        'Generic name: Building Blocks. Origin: USA. Quantity: 60 Pieces. Month and year of manufacture: May 2026. Maximum Retail Price (Incl. of all taxes): ₹2,400.00. Unit Sale Price: ₹40.00 per piece. Manufactured by Bricko Toys Inc., 400 Elm Avenue, Dayton, Ohio 45402, USA. Importer: Khilona Trading Co., 77 Sadar Bazaar, Delhi 110006. Customer care: Mr. A. Nair, Khilona Trading Co., 77 Sadar Bazaar, Delhi 110006. Telephone: 011-0000-7700. Email: play@khilona.example.com. Warning: Not suitable for children under 3 years.',
      ),
    ],
    facts: {
      commonName: d.named('Building Blocks'),
      countryOfOrigin: d.named('USA'),
      netQuantity: d.count(60),
      mrp: d.mrp(2400),
      unitPrice: d.per(40, 'piece'),
      madeOn: d.date(5, 2026),
      maker: d.party('Bricko Toys Inc.', '400 Elm Avenue, Dayton, Ohio 45402, USA'),
      importer: d.party('Khilona Trading Co.', '77 Sadar Bazaar, Delhi 110006'),
      consumerCare: d.care(
        'Mr. A. Nair',
        'Khilona Trading Co., 77 Sadar Bazaar, Delhi 110006',
        '011-0000-7700',
        'play@khilona.example.com',
      ),
    },
  },
  {
    id: 'edible-oil-pouch',
    pages: [
      t(10, 10, 12, 'Sunehri', BOLD) +
        t(10, 27, 5, 'Refined Sunflower Oil') +
        t(10, 70, 4, 'NET QUANTITY 1 L (910 g)'),
      table(
        6,
        6,
        2.2,
        [30, 70],
        [
          ['Net Quantity', '1 L (910 g)'],
          ['Maximum Retail Price', '₹ 168.00'],
          ['(Inclusive of all taxes)', ''],
          ['Date of Packing', '24 November 2026'],
          ['Best Before', '9 months from the date of packing'],
          ['Batch Number', 'SO-1126-04'],
        ],
      ) +
        p(
          6,
          32,
          100,
          2.2,
          'Packed & Marketed By: Sunehri Oils Pvt. Ltd., Survey 90, Gandhidham, Kutch, Gujarat 370201. FSSAI Licence Number 10000000000090.',
        ) +
        p(
          6,
          42,
          100,
          2.2,
          'For consumer complaints, please contact: Quality Manager, Sunehri Oils Pvt. Ltd., Survey 90, Gandhidham, Kutch, Gujarat 370201. Contact No: 02836-000-168, E-mail ID: care@sunehri.example.com',
        ),
    ],
    facts: {
      bestBefore: d.named('Best Before 9 months from the date of packing'),
      commonName: d.named('Refined Sunflower Oil'),
      netQuantity: d.volume(1000, 'L'),
      mrp: d.mrp(168),
      madeOn: d.date(11, 2026),
      packer: d.party('Sunehri Oils Pvt. Ltd.', 'Survey 90, Gandhidham, Kutch, Gujarat 370201'),
      consumerCare: d.care(
        'Quality Manager',
        'Sunehri Oils Pvt. Ltd., Survey 90, Gandhidham, Kutch, Gujarat 370201',
        '02836-000-168',
        'care@sunehri.example.com',
      ),
    },
  },
  {
    id: 'cloth-by-size',
    pages: [
      t(8, 6, 9, 'Reshmi', SERIF) +
        t(8, 19, 4, 'Cotton Bedsheet', SERIF) +
        t(8, 30, 2.6, 'Contents: 1 Bedsheet, 2 Pillow Covers') +
        t(8, 35, 2.6, 'Size: 274 cm x 274 cm') +
        t(8, 40, 2.6, 'Net quantity: 3 Pieces') +
        t(8, 46, 2.6, 'MRP ₹ 1,799 (Inclusive of all taxes)') +
        t(8, 51, 2.6, 'Mfg. month & year: 04/2026') +
        t(
          8,
          58,
          2.4,
          'Manufacturer’s name & address: Reshmi Weaves, 12 Textile Market, Panipat, Haryana 132103',
        ) +
        t(8, 64, 2.6, 'Customer care number: 0180-000-2740') +
        t(8, 68, 2.6, 'Customer care email: hello@reshmi.example.com'),
    ],
    facts: {
      dimensions: d.named('274 cm x 274 cm'),
      commonName: d.named('Cotton Bedsheet'),
      netQuantity: d.count(3),
      mrp: d.mrp(1799),
      madeOn: d.date(4, 2026),
      maker: d.party('Reshmi Weaves', '12 Textile Market, Panipat, Haryana 132103'),
      consumerCare: d.care('Customer care', '', '0180-000-2740', 'hello@reshmi.example.com'),
    },
  },
  {
    id: 'crowded-back-panel',
    pages: [
      t(6, 4, 7, 'Safai+', BOLD) +
        t(40, 6, 3.5, 'Bleaching Powder') +
        p(
          6,
          16,
          34,
          1.8,
          'CAUTION: Keep away from children. Do not mix with acid. If swallowed call a doctor. Store below 30°C. Use 2 g per litre of water.',
        ) +
        p(
          43,
          16,
          34,
          1.8,
          'Net Qty: 400 g\nMRP: Rs. 38.00\n(Inclusive of all taxes)\nUSP: Rs. 0.10 / g\nMfd on: 08.2026\nBatch: S-08/26-4',
        ) +
        p(
          80,
          16,
          34,
          1.8,
          'Manufactured By\nSafai Chemicals\nE-22 UPSIDC, Unnao, Uttar Pradesh - 209801\nMarketed By\nSafai Retail LLP\n9 Hazratganj, Lucknow, Uttar Pradesh - 226001',
        ) +
        p(
          6,
          44,
          108,
          1.8,
          'Customer Care: Safai Retail LLP, 9 Hazratganj, Lucknow, Uttar Pradesh - 226001; Tel. 0522 000 4000; Email safai@example.com; Website www.safai.example.com',
        ),
    ],
    facts: {
      commonName: d.named('Bleaching Powder'),
      netQuantity: d.mass(400),
      mrp: d.mrp(38),
      unitPrice: d.per(0.1, 'g'),
      madeOn: d.date(8, 2026),
      maker: d.party('Safai Chemicals', 'E-22 UPSIDC, Unnao, Uttar Pradesh - 209801'),
      consumerCare: d.care(
        'Customer Care',
        'Safai Retail LLP, 9 Hazratganj, Lucknow, Uttar Pradesh - 226001',
        '0522 000 4000',
        'safai@example.com',
      ),
    },
  },
  {
    id: 'small-sachet',
    pages: [
      t(5, 5, 6, 'Mehak', BOLD) +
        t(5, 14, 3, 'Henna Powder') +
        t(5, 20, 2, 'NET WT 25g') +
        t(5, 24, 2, 'MRP Rs10/- INCL OF ALL TAXES') +
        t(5, 28, 2, 'USP Rs0.40/g') +
        t(5, 32, 2, 'PKD.10/26') +
        p(
          5,
          37,
          60,
          1.8,
          'Pkd by: Mehak Herbals, 40 Sojat City, Pali, Rajasthan 306104\nCust. Care: 02960 000 025, mehak@example.com',
        ),
    ],
    facts: {
      commonName: d.named('Henna Powder'),
      netQuantity: d.mass(25),
      mrp: d.mrp(10),
      unitPrice: d.per(0.4, 'g'),
      madeOn: d.date(10, 2026),
      packer: d.party('Mehak Herbals', '40 Sojat City, Pali, Rajasthan 306104'),
      consumerCare: d.care('Cust. Care', '', '02960 000 025', 'mehak@example.com'),
    },
  },
];
