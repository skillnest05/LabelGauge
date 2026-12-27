import type { RuleId } from '../core/rules';

/** What happened to the planted mistakes, and to details that were right. */
export interface Score {
  failed: number;
  review: number;
  missed: number;
  /** Fails given to details that were right. */
  wrongFails: number;
  /** Correct labels that got at least one Fail. */
  correctLabelsFailed: number;
}

export const LABELS = { total: 40, correct: 10, planted: 33 };

/** The first run on 24 December 2026, before anything was changed. Never edit these numbers. */
export const FIRST_RUN: Score = {
  failed: 28,
  review: 3,
  missed: 2,
  wrongFails: 6,
  correctLabelsFailed: 1,
};

/** The same labels with the code as it is now. A test keeps these numbers true. */
export const NOW: Score = {
  failed: 29,
  review: 4,
  missed: 0,
  wrongFails: 0,
  correctLabelsFailed: 0,
};

/** Correct labels that still ask the user to look at something. */
export const CORRECT_LABELS_WITH_REVIEW = 10;

/** The planted mistakes and what the check says about them now. */
export const MISTAKES: { rule: RuleId; mistake: string; failed: number; review: number }[] = [
  { rule: 'LG-01', mistake: 'Company or PIN code left out', failed: 4, review: 0 },
  { rule: 'LG-02', mistake: 'No country of origin on an import', failed: 1, review: 0 },
  { rule: 'LG-05', mistake: 'Wrong unit, such as 2500 g for 2.5 kg', failed: 3, review: 0 },
  { rule: 'LG-06', mistake: '“1 dozen” as the quantity', failed: 1, review: 0 },
  { rule: 'LG-07', mistake: '“When packed” or “approx.”', failed: 1, review: 1 },
  { rule: 'LG-08', mistake: 'Date missing or in the future', failed: 2, review: 0 },
  { rule: 'LG-09', mistake: 'No “inclusive of all taxes”', failed: 3, review: 0 },
  { rule: 'LG-10', mistake: 'Unit price wrong or missing', failed: 5, review: 0 },
  { rule: 'LG-11', mistake: 'Phone or email left out', failed: 2, review: 1 },
  { rule: 'LG-12', mistake: 'Letters too small', failed: 4, review: 0 },
  { rule: 'LG-13', mistake: 'Letters too narrow', failed: 1, review: 0 },
  { rule: 'LG-14', mistake: 'Text too close to the quantity', failed: 1, review: 1 },
  { rule: 'LG-15', mistake: 'Pale MRP on white', failed: 0, review: 1 },
  { rule: 'LG-17', mistake: 'No dot on a cosmetic', failed: 1, review: 0 },
];

/** An earlier test of the reading step alone, on 20 other labels. Its first run. */
export const READING = { labels: 20, details: 137, right: 131 };

/** First run of the present photo reader, on labels that the photo reader was not adjusted on. */
export const PHOTOS = { labels: 20, boxes: 282, right: 266, wrongWithoutWarning: 0 };

/**
 * Openly licensed photos of real packs: 11 of them, with 57 details that can be read by eye. `right`
 * is after changes that were made with the same photos, so `firstRight` is the fairer figure.
 */
export const REAL_PHOTOS = { photos: 11, details: 57, firstRight: 6, right: 46 };

/**
 * Shoppers' photos of 27 other packs, in two sets. These are the first runs, before any change made
 * because of them: 31 of 68 details, one of them wrong without a warning, and then 11 of 31 and none.
 */
export const NEW_PHOTOS = { photos: 27, details: 99, firstRight: 42, wrongWithoutWarning: 1 };

/**
 * A later round with 25 more packs, food left out. Again first runs only: 57 of 89 details, two of
 * them wrong without a warning, and then, after that was fixed, 30 of 47 and none.
 */
export const LATER_PHOTOS = { photos: 25, details: 136, firstRight: 87, wrongWithoutWarning: 2 };

/**
 * The latest seven rounds, with 16, 16, 16, 22, 18, 16 and 18 packs. First runs only: 53 of 96 details, one of
 * them wrong without a warning (the first of two factories, where the batch number tells which), then
 * 67 of 98 and none, then 74 of 108 and three (a price with a space in it, the first of two factories
 * again in other words, and a product name where the pack also gives a generic one), then 100 of 150 and
 * four (a date taken for the price, an email address with a phone number stuck to it, and two addresses
 * with a part missing), then 103 of 137 and two ("P" for "Made in P.R.C.", and a whole address with two
 * other lines in front of it), then 42 of 66 and one ("India For EXPORT ONLY" as the country), and
 * then 47 of 102 and none.
 *
 * Most rounds counted product names, and one known part of each address, such as its PIN code. The
 * second of these seven counted neither, and only the last five compared whole addresses.
 */
export const LATEST_PHOTOS = {
  photos: 122,
  details: 757,
  firstRight: 486,
  wrongWithoutWarning: 11,
};
/** Product names and whole addresses in the last round, which are part of the figures above. */
export const LAST_ROUND = {
  details: 102,
  detailsRight: 47,
  names: 15,
  namesRight: 7,
  addresses: 15,
  addressesRight: 2,
  prices: 12,
  pricesRight: 2,
  /** The amount was right, but "inclusive of all taxes" was not seen. */
  amountsRight: 6,
};

/**
 * Results for the 34 packs of the last two rounds. What each pack says was written down before the
 * first run. Nobody touched the answers, and none of the photos shows a whole pack. The three others
 * were made before 2024, which is older than the rules covered here.
 */
export const VERDICTS = { packs: 34, asExpected: 31, wrongFails: 0, wrongPasses: 0 };
/**
 * Twelve of them show almost every detail: three in one round and nine in the next. With their details
 * confirmed, as a careful user would, two were refused as too old. Of the first three, two got a Fail
 * that they did not deserve on the first run: they point to an address given elsewhere on the pack.
 * That was fixed, and in the next round none of the nine got one.
 */
export const CONFIRMED_VERDICTS = { packs: 12, wrongFailsFirst: 2, wrongFails: 0 };

/** Heights of digits and capitals on photos with exactly marked corners, compared with the artwork. */
export const PHOTO_SIZES = {
  photos: 20,
  details: 130,
  measured: 125,
  largestErrorPercent: 8,
  /** Details whose error was larger than the margin that the check allows for. */
  outsideMargin: 0,
};

/** The same labels with the printed card beside them, and no marks by hand. */
export const CARD_SIZES = { ...PHOTO_SIZES, details: 127, measured: 102, largestErrorPercent: 17 };
