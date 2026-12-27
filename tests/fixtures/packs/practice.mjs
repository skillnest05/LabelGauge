// Labels used while building the detail finder. Every company, address and number is made up.
import * as d from './draw.mjs';
const { t, p, table, block, BOLD, SERIF, NARROW, WHITE } = d;

const kaveri = 'Kaveri Home Care Pvt. Ltd.';
const kaveriAddress = '14 Residency Road, Bengaluru, Karnataka 560025';

export default [
  {
    id: 'one-detail-per-line',
    pages: [
      t(10, 8, 9, 'SHINO', BOLD) +
        t(10, 20, 5, 'Dishwash Powder') +
        t(10, 30, 2.6, 'Net Qty: 500 g') +
        t(10, 36, 2.6, 'MRP: ₹125.00 (Inclusive of all taxes)') +
        t(10, 42, 2.6, 'Unit Sale Price: ₹0.25 per g') +
        t(10, 48, 2.6, 'Mfg. Date: 11/2026') +
        t(10, 54, 2.6, `Manufactured by: ${kaveri}`) +
        t(10, 58, 2.6, '14 Residency Road, Bengaluru, Karnataka 560025') +
        t(10, 66, 2.6, `Customer Care Manager, ${kaveriAddress}`) +
        t(10, 70, 2.6, 'Phone: 1800 000 0114  Email: care@shino.example.com'),
    ],
    facts: {
      commonName: d.named('Dishwash Powder'),
      netQuantity: d.mass(500),
      mrp: d.mrp(125),
      unitPrice: d.per(0.25, 'g'),
      madeOn: d.date(11, 2026),
      maker: d.party(kaveri, kaveriAddress),
      consumerCare: d.care(
        'Customer Care Manager',
        kaveriAddress,
        '1800 000 0114',
        'care@shino.example.com',
      ),
    },
  },
  {
    id: 'table-with-colons',
    pages: [
      t(8, 6, 8, 'Lumora', SERIF) +
        t(8, 17, 4, 'Scented Candle', SERIF) +
        table(
          8,
          28,
          2.5,
          [32, 3, 60],
          [
            ['Generic Name', ':', 'Wax Candle'],
            ['Net Quantity', ':', '200 g'],
            ['M.R.P.', ':', 'Rs. 349.00 (Incl. of all taxes)'],
            ['Unit Sale Price', ':', 'Rs. 1.75/g'],
            ['Month & Year of Mfg.', ':', 'OCT 2026'],
            ['Batch No.', ':', 'LM2210'],
            ['Manufactured By', ':', 'Lumora Crafts LLP'],
            ['', '', 'Plot 7, Sector 5, Noida, Uttar Pradesh 201301'],
            ['Customer Care', ':', '+91 98000 00021, help@lumora.example.com'],
          ],
        ),
    ],
    facts: {
      commonName: d.named('Wax Candle'),
      netQuantity: d.mass(200),
      mrp: d.mrp(349),
      unitPrice: d.per(1.75, 'g'),
      madeOn: d.date(10, 2026),
      maker: d.party('Lumora Crafts LLP', 'Plot 7, Sector 5, Noida, Uttar Pradesh 201301'),
      consumerCare: d.care('Customer Care', '', '+91 98000 00021', 'help@lumora.example.com'),
    },
  },
  {
    id: 'front-and-back',
    pages: [
      block(0, 0, 120, 90, '#0b5d4a') +
        t(12, 15, 14, 'NEEMSA', BOLD + WHITE) +
        t(12, 36, 5, 'Herbal Floor Cleaner', WHITE) +
        t(80, 76, 5, '1 L', BOLD + WHITE),
      p(
        6,
        6,
        108,
        2.4,
        'Directions: Mix 20 ml in 4 L of water and mop. Do not rinse. Keep away from children.',
      ) +
        p(
          6,
          18,
          60,
          2.4,
          'Mfd. by: Neemsa Hygiene Products, Survey No. 41/2, Pirangut, Pune, Maharashtra 412115',
        ) +
        p(
          6,
          32,
          60,
          2.4,
          'For complaints or feedback, contact: Consumer Care Cell, at the above address.\nTel: 020-0000 4112\nE-mail: care@neemsa.example.in',
        ) +
        table(
          72,
          20,
          2.4,
          [18, 30],
          [
            ['Net Vol.', '1 L'],
            ['MRP ₹', '199.00'],
            ['', '(incl. of all taxes)'],
            ['USP ₹', '199.00 per L'],
            ['Mfg. Dt.', '09/26'],
            ['Use before', '09/28'],
          ],
        ),
    ],
    facts: {
      bestBefore: d.named('Use before 09/28'),
      commonName: d.named('Herbal Floor Cleaner'),
      netQuantity: d.volume(1000, 'L'),
      mrp: d.mrp(199),
      unitPrice: d.per(199, 'L'),
      madeOn: d.date(9, 2026),
      maker: d.party(
        'Neemsa Hygiene Products',
        'Survey No. 41/2, Pirangut, Pune, Maharashtra 412115',
      ),
      consumerCare: d.care(
        'Consumer Care Cell',
        'Survey No. 41/2, Pirangut, Pune, Maharashtra 412115',
        '020-0000 4112',
        'care@neemsa.example.in',
      ),
    },
  },
  {
    id: 'one-dense-paragraph',
    pages: [
      t(8, 6, 10, 'Tarang', BOLD) +
        t(8, 20, 4, 'Detergent Bar') +
        p(
          8,
          32,
          100,
          2.3,
          'Commodity: Detergent Bar. Net Weight: 250 g when packed. Maximum Retail Price: Rs. 32.00 inclusive of all taxes. Unit Sale Price: Rs. 0.13 per g. Pkd. on: Nov. 2026. Batch No.: T-1109. Manufactured by Tarang Soaps Limited, 221 GIDC Estate, Vapi, Gujarat 396195. For any query or complaint write to Customer Service Officer, Tarang Soaps Limited, 221 GIDC Estate, Vapi, Gujarat 396195, call 1800-000-2210 or email support@tarang.example.com.',
        ),
    ],
    facts: {
      commonName: d.named('Detergent Bar'),
      netQuantity: d.mass(250),
      mrp: d.mrp(32),
      unitPrice: d.per(0.13, 'g'),
      madeOn: d.date(11, 2026),
      maker: d.party('Tarang Soaps Limited', '221 GIDC Estate, Vapi, Gujarat 396195'),
      consumerCare: d.care(
        'Customer Service Officer',
        'Tarang Soaps Limited, 221 GIDC Estate, Vapi, Gujarat 396195',
        '1800-000-2210',
        'support@tarang.example.com',
      ),
    },
  },
  {
    id: 'capitals-narrow-font',
    pages: [
      t(8, 6, 12, 'BOLTRON', NARROW) +
        t(8, 22, 5, 'LED BULB 9 W', NARROW) +
        t(8, 34, 2.8, 'NET QUANTITY : 1 UNIT', NARROW) +
        t(8, 39, 2.8, 'MRP RS. 99/- (INCL. OF ALL TAXES)', NARROW) +
        t(8, 44, 2.8, 'MFD: 08/2026   BATCH: BT08', NARROW) +
        t(8, 49, 2.8, 'MFD. BY: BOLTRON LIGHTING PVT LTD', NARROW) +
        t(8, 53, 2.8, '9 INDUSTRIAL AREA PHASE II, CHANDIGARH 160002', NARROW) +
        t(8, 60, 2.8, 'CUSTOMER CARE: 1800 000 9009 | CARE@BOLTRON.EXAMPLE.COM', NARROW) +
        t(8, 70, 2.2, '220-240 V AC, 50 HZ. LUMENS: 900. LIFE: 25000 HOURS', NARROW),
    ],
    facts: {
      commonName: d.named('LED BULB 9 W'),
      netQuantity: d.count(1),
      mrp: d.mrp(99),
      madeOn: d.date(8, 2026),
      maker: d.party('BOLTRON LIGHTING PVT LTD', '9 INDUSTRIAL AREA PHASE II, CHANDIGARH 160002'),
      consumerCare: d.care('CUSTOMER CARE', '', '1800 000 9009', 'CARE@BOLTRON.EXAMPLE.COM'),
    },
  },
  {
    id: 'hindi-only',
    pages: [
      t(8, 6, 9, 'गंगोत्री', BOLD) +
        t(8, 20, 5, 'बर्तन धोने का पाउडर') +
        t(8, 32, 3, 'शुद्ध मात्रा: ५०० ग्राम') +
        t(8, 38, 3, 'अधिकतम खुदरा मूल्य: ₹ ६०.०० (सभी करों सहित)') +
        t(8, 44, 3, 'इकाई विक्रय मूल्य: ₹ ०.१२ प्रति ग्राम') +
        t(8, 50, 3, 'निर्माण तिथि: १०/२०२६') +
        t(8, 56, 3, 'निर्माता: गंगोत्री गृह उद्योग') +
        t(8, 61, 3, '१२ स्टेशन रोड, हरिद्वार, उत्तराखंड २४९४०१') +
        t(8, 70, 3, 'ग्राहक सेवा: १८०० ००० ०४४४, seva@gangotri.example.in'),
    ],
    facts: {
      commonName: d.named('बर्तन धोने का पाउडर'),
      netQuantity: d.mass(500),
      mrp: d.mrp(60),
      unitPrice: d.per(0.12, 'g'),
      madeOn: d.date(10, 2026),
      maker: d.party('गंगोत्री गृह उद्योग', '१२ स्टेशन रोड, हरिद्वार, उत्तराखंड २४९४०१'),
      consumerCare: d.care('ग्राहक सेवा', '', '१८०० ००० ०४४४', 'seva@gangotri.example.in'),
    },
  },
  {
    id: 'hindi-and-english',
    pages: [
      t(8, 6, 9, 'Suvarna सुवर्णा', BOLD) +
        t(8, 20, 4, 'Agarbatti / अगरबत्ती') +
        t(8, 32, 2.6, 'Net Qty. / शुद्ध मात्रा: 100 g') +
        t(8, 38, 2.6, 'M.R.P. / अधिकतम खुदरा मूल्य: ₹50.00') +
        t(8, 42, 2.6, '(Inclusive of all taxes / सभी करों सहित)') +
        t(8, 48, 2.6, 'Unit Sale Price / इकाई विक्रय मूल्य: ₹0.50 per g') +
        t(8, 54, 2.6, 'Packed on / पैकिंग तिथि: 07/2026') +
        p(
          8,
          60,
          90,
          2.6,
          'Manufactured by / निर्माता: Suvarna Dhoop Works, 5 Mysore Road, Mysuru, Karnataka 570001',
        ) +
        p(8, 72, 90, 2.6, 'Consumer Care / उपभोक्ता सेवा: 0821 000 5511, hello@suvarna.example.com'),
    ],
    facts: {
      commonName: d.named('Agarbatti / अगरबत्ती'),
      netQuantity: d.mass(100),
      mrp: d.mrp(50),
      unitPrice: d.per(0.5, 'g'),
      madeOn: d.date(7, 2026),
      maker: d.party('Suvarna Dhoop Works', '5 Mysore Road, Mysuru, Karnataka 570001'),
      consumerCare: d.care('Consumer Care', '', '0821 000 5511', 'hello@suvarna.example.com'),
    },
  },
  {
    id: 'import-sticker',
    pages: [
      table(
        6,
        6,
        2.4,
        [34, 74],
        [
          ['Product Name:', 'Stainless Steel Water Bottle'],
          ['Country of Origin:', 'China'],
          ['Net Quantity:', '1 N'],
          ['MRP:', 'Rs. 1,299.00 (Inclusive of all taxes)'],
          ['Month & Year of Import:', '06/2026'],
          ['Manufactured by:', 'Ningbo Hydro Goods Co., Ltd., 88 Port Road, Ningbo, China'],
          ['Imported by:', 'Trailmark Imports Private Limited'],
          ['', '3rd Floor, Marol Naka, Andheri East, Mumbai, Maharashtra 400059'],
          ['For Consumer Complaints:', 'Customer Relations Manager, at the importer’s address'],
          ['', 'Ph: +91 22 0000 7781, care@trailmark.example.com'],
        ],
      ),
    ],
    facts: {
      commonName: d.named('Stainless Steel Water Bottle'),
      countryOfOrigin: d.named('China'),
      netQuantity: d.count(1),
      mrp: d.mrp(1299),
      madeOn: d.date(6, 2026),
      maker: d.party('Ningbo Hydro Goods Co., Ltd.', '88 Port Road, Ningbo, China'),
      importer: d.party(
        'Trailmark Imports Private Limited',
        '3rd Floor, Marol Naka, Andheri East, Mumbai, Maharashtra 400059',
      ),
      consumerCare: d.care(
        'Customer Relations Manager',
        '3rd Floor, Marol Naka, Andheri East, Mumbai, Maharashtra 400059',
        '+91 22 0000 7781',
        'care@trailmark.example.com',
      ),
    },
  },
  {
    // The old Rupee Foradian font shows a backtick as the rupee sign.
    id: 'backtick-rupee',
    pages: [
      t(8, 6, 9, 'Dhavala', BOLD) +
        t(8, 20, 4, 'Camphor Tablets') +
        t(8, 32, 2.6, 'Net Wt. 50 gms') +
        t(8, 38, 2.6, 'M.R.P. ` 85/- incl. of all taxes') +
        t(8, 44, 2.6, 'USP ` 1.70 per gm') +
        t(8, 50, 2.6, 'Mfg. Dt.: SEP-26') +
        t(8, 56, 2.6, 'Mfd. & Mktd. by: Dhavala Camphor Works,') +
        t(8, 60, 2.6, '17/3 Raja Street, Coimbatore - 641001, Tamil Nadu') +
        t(8, 68, 2.6, 'Consumer Helpline: 0422-0001717  mail@dhavala.example.com'),
    ],
    facts: {
      commonName: d.named('Camphor Tablets'),
      netQuantity: d.mass(50),
      mrp: d.mrp(85),
      unitPrice: d.per(1.7, 'g'),
      madeOn: d.date(9, 2026),
      maker: d.party('Dhavala Camphor Works', '17/3 Raja Street, Coimbatore - 641001, Tamil Nadu'),
      consumerCare: d.care('Consumer Helpline', '', '0422-0001717', 'mail@dhavala.example.com'),
    },
  },
  {
    id: 'stamp-area',
    pages: [
      t(8, 6, 8, 'Pristine', BOLD) +
        t(8, 17, 4, 'Glass Cleaner') +
        t(8, 26, 3, 'Contents: 500 ml') +
        block(60, 30, 54, 30, '#f2f2f2') +
        table(
          62,
          32,
          2.4,
          [20, 30],
          [
            ['Batch No.', 'PG-0912'],
            ['Mfg. Date', '12 SEP 2026'],
            ['Best Before', '11 SEP 2028'],
            ['MRP (₹)', '145.00'],
            ['USP (₹/ml)', '0.29'],
          ],
        ) +
        t(62, 52, 2.2, 'MRP inclusive of all taxes') +
        p(
          8,
          36,
          48,
          2.3,
          'Manufactured by:\nPristine Surface Care Pvt Ltd\nKhasra 210, Village Kundli\nSonipat, Haryana 131028',
        ) +
        p(
          8,
          60,
          48,
          2.3,
          'Consumer Care:\nThe Manager, Customer Care\nPristine Surface Care Pvt Ltd\nKhasra 210, Village Kundli\nSonipat, Haryana 131028\nToll Free: 1800 000 3355\ncare@pristine.example.com',
        ),
    ],
    facts: {
      bestBefore: d.named('Best Before 11 SEP 2028'),
      commonName: d.named('Glass Cleaner'),
      netQuantity: d.volume(500),
      mrp: d.mrp(145),
      unitPrice: d.per(0.29, 'ml'),
      madeOn: d.date(9, 2026),
      maker: d.party(
        'Pristine Surface Care Pvt Ltd',
        'Khasra 210, Village Kundli Sonipat, Haryana 131028',
      ),
      consumerCare: d.care(
        'The Manager, Customer Care',
        'Pristine Surface Care Pvt Ltd Khasra 210, Village Kundli Sonipat, Haryana 131028',
        '1800 000 3355',
        'care@pristine.example.com',
      ),
    },
  },
  {
    id: 'turned-side-panel',
    pages: [
      t(30, 10, 10, 'Vistaar', BOLD) +
        t(30, 24, 4.5, 'Room Freshener') +
        t(30, 76, 4, 'Net Vol. 250 ml') +
        [
          'MRP ₹ 175.00 (Incl. of all taxes)',
          'USP ₹ 0.70/ml',
          'MFG 05/2026  EXP 04/2028',
          'Mfd. by: Vistaar Aromas, B-12 MIDC, Taloja, Navi Mumbai, Maharashtra 410208',
          'Customer care: 022 0000 1212, info@vistaar.example.com',
        ]
          .map((text, i) =>
            t(24 - i * 4, 4, 2.1, text, 'transform:rotate(90deg);transform-origin:0 0;'),
          )
          .join(''),
    ],
    facts: {
      bestBefore: d.named('EXP 04/2028'),
      commonName: d.named('Room Freshener'),
      netQuantity: d.volume(250),
      mrp: d.mrp(175),
      unitPrice: d.per(0.7, 'ml'),
      madeOn: d.date(5, 2026),
      maker: d.party('Vistaar Aromas', 'B-12 MIDC, Taloja, Navi Mumbai, Maharashtra 410208'),
      consumerCare: d.care('Customer care', '', '022 0000 1212', 'info@vistaar.example.com'),
    },
  },
  {
    id: 'large-price-splash',
    pages: [
      t(8, 6, 9, 'Zesta', BOLD) +
        t(8, 20, 4.5, 'Toilet Cleaner') +
        block(70, 6, 44, 20, '#ffd400') +
        t(73, 9, 4, 'SAVE Rs 30', BOLD) +
        t(73, 16, 3, '20% EXTRA FREE') +
        t(8, 34, 2.8, 'Net Quantity 600 ml (500 ml + 100 ml Free)') +
        t(8, 40, 2.8, 'MRP Rs 110.00 Inclusive of all taxes') +
        t(8, 46, 2.8, 'Rs 0.18 per ml') +
        t(8, 52, 2.8, 'Date of Mfg: 03.2026') +
        p(
          8,
          58,
          100,
          2.4,
          'Manufactured by Zesta Chem Industries, C-9 Okhla Phase 1, New Delhi 110020. For feedback: Consumer Services Dept., C-9 Okhla Phase 1, New Delhi 110020. Phone 011 0000 6262. Email: hello@zesta.example.com. Mfg. Lic. No. 22/UA/2019.',
        ),
    ],
    facts: {
      commonName: d.named('Toilet Cleaner'),
      netQuantity: d.volume(600),
      mrp: d.mrp(110),
      unitPrice: d.per(0.18, 'ml'),
      madeOn: d.date(3, 2026),
      maker: d.party('Zesta Chem Industries', 'C-9 Okhla Phase 1, New Delhi 110020'),
      consumerCare: d.care(
        'Consumer Services Dept.',
        'C-9 Okhla Phase 1, New Delhi 110020',
        '011 0000 6262',
        'hello@zesta.example.com',
      ),
    },
  },
  {
    id: 'multipack-soap',
    pages: [
      t(8, 6, 10, 'Komal', SERIF) +
        t(8, 20, 4, 'Bathing Bar', SERIF) +
        t(8, 32, 2.8, 'Net Quantity: 4 x 125 g = 500 g') +
        t(8, 38, 2.8, 'MRP for 4 units: ₹ 160.00 (incl. of all taxes)') +
        t(8, 44, 2.8, 'Unit Sale Price: ₹ 0.32 per g') +
        t(8, 50, 2.8, 'Pkd: JUL 2026') +
        t(
          8,
          56,
          2.8,
          'Packed by: Komal Personal Care, 60 Feet Road, Indore 452001, Madhya Pradesh',
        ) +
        t(8, 62, 2.8, 'Contact: Customer Care, Komal Personal Care, 60 Feet Road, Indore 452001') +
        t(8, 66, 2.8, 'Tel. 0731 000 8080, komal@example.com'),
    ],
    facts: {
      commonName: d.named('Bathing Bar'),
      netQuantity: d.mass(500),
      mrp: d.mrp(160),
      unitPrice: d.per(0.32, 'g'),
      madeOn: d.date(7, 2026),
      packer: d.party('Komal Personal Care', '60 Feet Road, Indore 452001, Madhya Pradesh'),
      consumerCare: d.care(
        'Customer Care',
        'Komal Personal Care, 60 Feet Road, Indore 452001',
        '0731 000 8080',
        'komal@example.com',
      ),
    },
  },
  {
    id: 'ten-pens',
    pages: [
      t(8, 6, 9, 'Likho', BOLD) +
        t(8, 19, 4, 'Ball Point Pens') +
        t(80, 8, 6, '10', BOLD) +
        t(80, 16, 3, 'PENS') +
        table(
          8,
          32,
          2.3,
          [30, 60],
          [
            ['Net Qty', '10 Pcs'],
            ['MRP (Incl. of all taxes)', 'Rs 100.00'],
            ['Unit price', 'Rs 10.00 per piece'],
            ['Mfg month/year', 'Jan 2026'],
            ['Mfd by', 'Likho Stationers Pvt Ltd, 8 College Street, Kolkata, West Bengal 700073'],
            ['Customer Support', '033 0000 1010 / write@likho.example.com'],
          ],
        ),
    ],
    facts: {
      commonName: d.named('Ball Point Pens'),
      netQuantity: d.count(10),
      mrp: d.mrp(100),
      unitPrice: d.per(10, 'piece'),
      madeOn: d.date(1, 2026),
      maker: d.party('Likho Stationers Pvt Ltd', '8 College Street, Kolkata, West Bengal 700073'),
      consumerCare: d.care('Customer Support', '', '033 0000 1010', 'write@likho.example.com'),
    },
  },
  {
    id: 'tape-by-length',
    pages: [
      t(8, 6, 8, 'GripOn', BOLD) +
        t(8, 18, 4, 'Masking Tape') +
        t(8, 30, 2.6, 'Size: 24 mm x 20 m') +
        t(8, 36, 2.6, 'Net Length: 20 m') +
        t(8, 42, 2.6, 'MRP: Rs. 60.00') +
        t(8, 48, 2.6, 'Unit Sale Price: Rs. 3.00/m') +
        t(8, 54, 2.6, 'Mfg: 02/2026') +
        t(
          8,
          60,
          2.6,
          'Manufacturer: GripOn Adhesives Ltd., 45 Ring Road, Surat, Gujarat - 395002',
        ) +
        t(8, 66, 2.6, 'Customer care no.: 0261-000-4545. Email: care@gripon.example.com'),
    ],
    facts: {
      dimensions: d.named('24 mm x 20 m'),
      commonName: d.named('Masking Tape'),
      netQuantity: d.length(2000, 'm'),
      mrp: d.mrp(60, false),
      unitPrice: d.per(3, 'm'),
      madeOn: d.date(2, 2026),
      maker: d.party('GripOn Adhesives Ltd.', '45 Ring Road, Surat, Gujarat - 395002'),
      consumerCare: d.care('Customer care', '', '0261-000-4545', 'care@gripon.example.com'),
    },
  },
  {
    // Has no unit price, date or consumer care. Nothing should be suggested for them.
    id: 'details-missing',
    pages: [
      t(8, 6, 9, 'Rangoli', BOLD) +
        t(8, 20, 4, 'Wall Paint') +
        t(8, 34, 2.6, 'Net Quantity: 4 L') +
        t(8, 40, 2.6, 'MRP: ₹ 1,450.00 (Incl. of all taxes)') +
        t(8, 46, 2.6, 'Batch No.: R4-771') +
        t(8, 52, 2.6, 'Best before 36 months from the date of manufacture') +
        t(8, 58, 2.6, 'Mfd. by: Rangoli Coatings Pvt. Ltd., Jigani, Bengaluru 560105') +
        t(8, 66, 2.4, 'Coverage: 120-140 sq ft per L. Drying time: 30 minutes.') +
        t(8, 72, 2.4, '8 901234 567894'),
    ],
    facts: {
      bestBefore: d.named('Best before 36 months from the date of manufacture'),
      commonName: d.named('Wall Paint'),
      netQuantity: d.volume(4000, 'L'),
      mrp: d.mrp(1450),
      maker: d.party('Rangoli Coatings Pvt. Ltd.', 'Jigani, Bengaluru 560105'),
    },
  },
  {
    id: 'maker-packer-marketer',
    pages: [
      t(8, 6, 9, 'Aarogya', BOLD) +
        t(8, 19, 4, 'Hand Sanitizer') +
        t(8, 28, 3, 'Net Vol: 100 ml') +
        p(
          6,
          36,
          34,
          2.1,
          'Manufactured by:\nSterigen Labs\n11 Baddi Road, Solan, Himachal Pradesh 173205',
        ) +
        p(
          43,
          36,
          34,
          2.1,
          'Packed by:\nCleanfill Packaging\n72 Site IV, Sahibabad, Ghaziabad, Uttar Pradesh 201010',
        ) +
        p(80, 36, 34, 2.1, 'Marketed by:\nAarogya Wellness LLP\n5 Lodhi Colony, New Delhi 110003') +
        t(6, 60, 2.3, 'M.R.P. ₹50.00 (Inclusive of all taxes)   ₹0.50/ml') +
        t(6, 65, 2.3, 'Mfg. Date: 04/2026   Exp. Date: 03/2028   B. No. AH11') +
        t(6, 72, 2.3, 'Consumer care: Aarogya Wellness LLP, 5 Lodhi Colony, New Delhi 110003') +
        t(6, 76, 2.3, '1800 000 6060 | care@aarogya.example.com'),
    ],
    facts: {
      bestBefore: d.named('Exp. Date: 03/2028'),
      commonName: d.named('Hand Sanitizer'),
      netQuantity: d.volume(100),
      mrp: d.mrp(50),
      unitPrice: d.per(0.5, 'ml'),
      madeOn: d.date(4, 2026),
      maker: d.party('Sterigen Labs', '11 Baddi Road, Solan, Himachal Pradesh 173205'),
      packer: d.party(
        'Cleanfill Packaging',
        '72 Site IV, Sahibabad, Ghaziabad, Uttar Pradesh 201010',
      ),
      consumerCare: d.care(
        'Consumer care',
        'Aarogya Wellness LLP, 5 Lodhi Colony, New Delhi 110003',
        '1800 000 6060',
        'care@aarogya.example.com',
      ),
    },
  },
  {
    // Drawn in a scrambled order, as design programs often save text.
    id: 'scrambled-order',
    scrambled: true,
    pages: [
      t(8, 6, 9, 'Mitti', SERIF) +
        t(8, 20, 4, 'Potting Soil Mix', SERIF) +
        t(8, 32, 2.5, 'NET WT.') +
        t(8, 36, 5, '5 kg', BOLD) +
        t(45, 32, 2.5, 'MRP (Incl. of all taxes)') +
        t(45, 36, 5, '₹ 299', BOLD) +
        t(85, 32, 2.5, 'UNIT PRICE') +
        t(85, 36, 5, '₹ 59.80/kg', BOLD) +
        t(8, 48, 2.5, 'PACKED ON') +
        t(8, 52, 3.5, 'June 2026') +
        t(8, 62, 2.5, 'Manufactured & packed by') +
        t(8, 66, 2.5, 'Mitti Organics') +
        t(8, 70, 2.5, '3 Farm Lane, Nashik, Maharashtra 422003') +
        t(70, 62, 2.5, 'Questions? Contact Customer Care') +
        t(70, 66, 2.5, '0253 000 3131') +
        t(70, 70, 2.5, 'grow@mitti.example.com'),
    ],
    facts: {
      commonName: d.named('Potting Soil Mix'),
      netQuantity: d.mass(5000, 'kg'),
      mrp: d.mrp(299),
      unitPrice: d.per(59.8, 'kg'),
      madeOn: d.date(6, 2026),
      maker: d.party('Mitti Organics', '3 Farm Lane, Nashik, Maharashtra 422003'),
      consumerCare: d.care('Customer Care', '', '0253 000 3131', 'grow@mitti.example.com'),
    },
  },
  {
    id: 'food-pouch',
    pages: [
      t(10, 10, 12, 'Annapoorna', BOLD) +
        t(10, 28, 5, 'Roasted Peanuts') +
        t(10, 76, 4, 'NET WEIGHT 200 g'),
      p(
        5,
        5,
        52,
        2.1,
        'Ingredients: Peanuts (96%), Edible Salt, Spices (2%).\nNutritional information per 100 g (approx.): Energy 600 kcal, Protein 25 g, Carbohydrate 20 g, Total Sugars 4 g, Fat 48 g, Sodium 420 mg. Serving size 20 g. Servings per pack: 10.\nAllergen advice: Contains peanuts.',
      ) +
        p(
          62,
          5,
          52,
          2.1,
          'Manufactured by: Annapoorna Foods Pvt. Ltd., Plot No. 18, Food Park, Kota, Rajasthan 324005\nFSSAI Lic. No. 10000000000018',
        ) +
        table(
          62,
          26,
          2.2,
          [22, 30],
          [
            ['Batch No.:', 'AP26K'],
            ['Pkd. Date:', '15/11/2026'],
            ['Best Before:', '6 months from packaging'],
            ['MRP:', '₹ 60.00 (Incl. of all taxes)'],
            ['USP:', '₹ 0.30/g'],
          ],
        ) +
        p(
          62,
          46,
          52,
          2.1,
          'For feedback/complaints contact: Customer Care Executive, Annapoorna Foods Pvt. Ltd., Plot No. 18, Food Park, Kota, Rajasthan 324005. Phone: 0744-000-1818. Email: feedback@annapoorna.example.com',
        ),
    ],
    facts: {
      bestBefore: d.named('Best Before: 6 months from packaging'),
      commonName: d.named('Roasted Peanuts'),
      netQuantity: d.mass(200),
      mrp: d.mrp(60),
      unitPrice: d.per(0.3, 'g'),
      madeOn: d.date(11, 2026),
      maker: d.party(
        'Annapoorna Foods Pvt. Ltd.',
        'Plot No. 18, Food Park, Kota, Rajasthan 324005',
      ),
      consumerCare: d.care(
        'Customer Care Executive',
        'Annapoorna Foods Pvt. Ltd., Plot No. 18, Food Park, Kota, Rajasthan 324005',
        '0744-000-1818',
        'feedback@annapoorna.example.com',
      ),
    },
  },
  {
    id: 'price-in-large-type',
    pages: [
      t(8, 6, 9, 'Swachh', BOLD) +
        t(8, 19, 4, 'Garbage Bags') +
        t(8, 30, 2.6, 'Net Content: 30 Bags') +
        t(8, 40, 2.4, 'MRP') +
        t(20, 36, 8, '₹90', BOLD) +
        t(45, 38, 2.4, 'Inclusive of') +
        t(45, 41, 2.4, 'all taxes') +
        t(70, 40, 2.4, '₹3.00 per number') +
        t(8, 52, 2.4, 'MONTH/YEAR OF MANUFACTURE: AUGUST 2026') +
        t(8, 58, 2.4, 'Mfg. by: Swachh Polymers, 90 Feet Road, Rajkot, Gujarat 360004, India') +
        t(8, 64, 2.4, 'Customer Care Officer: 90 Feet Road, Rajkot, Gujarat 360004, India') +
        t(8, 68, 2.4, 'Mob: 98000 00390  e-mail: swachh@example.com'),
    ],
    facts: {
      commonName: d.named('Garbage Bags'),
      netQuantity: d.count(30),
      mrp: d.mrp(90),
      unitPrice: d.per(3, 'piece'),
      madeOn: d.date(8, 2026),
      maker: d.party('Swachh Polymers', '90 Feet Road, Rajkot, Gujarat 360004, India'),
      consumerCare: d.care(
        'Customer Care Officer',
        '90 Feet Road, Rajkot, Gujarat 360004, India',
        '98000 00390',
        'swachh@example.com',
      ),
    },
  },
];
