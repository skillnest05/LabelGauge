import { z } from 'zod';
import type { LabelFacts } from '../core/rules';

/** Strict, so nothing we do not know, such as artwork, can be saved by mistake. */
const size = z.number().min(0).max(1e9);
const whole = z.int().min(0);
const text = (most: number) => z.string().max(most);
const place = z.number().min(-1e6).max(1e6);

const letterSize = z.strictObject({ widthMm: size, heightMm: size });
const letters = z.discriminatedUnion('state', [
  z.strictObject({
    state: z.literal('measured'),
    digitsMm: size.exactOptional(),
    capitalsMm: size.exactOptional(),
    lowercaseMm: size.exactOptional(),
    otherScriptsMm: size.exactOptional(),
    narrowest: letterSize.exactOptional(),
    narrowestOther: letterSize.exactOptional(),
    errorMm: size.exactOptional(),
  }),
  z.strictObject({
    state: z.literal('unmeasurable'),
    reason: z
      .enum([
        'font-not-embedded',
        'legacy-hindi-font',
        'unknown-letters',
        'no-letters',
        'photo',
        'photo-unclear',
      ])
      .exactOptional(),
  }),
]);
const evidence = z.strictObject({
  page: z.int().min(1).max(10),
  box: z.tuple([place, place, place, place]),
});

const field = <T extends z.ZodType>(value: T) =>
  z.discriminatedUnion('state', [
    z.strictObject({
      state: z.literal('present'),
      value,
      letters: letters.exactOptional(),
      evidence: evidence.exactOptional(),
    }),
    z.strictObject({ state: z.literal('missing') }),
    z.strictObject({ state: z.literal('unknown') }),
  ]);

const unit = z.enum(['g', 'kg', 'ml', 'L', 'cm', 'm', 'piece', 'other']);
const party = z.strictObject({ name: text(300), address: text(600) });
const words = z.strictObject({ text: text(600) });
const contrastRatio = size.exactOptional();
const marking = z.enum(['printed', 'moulded']);

const factsSchema = z.strictObject({
  // The installed app may be a version from before the answers with a default existed.
  source: z.enum(['artwork', 'photo', 'listing']).default('artwork'),
  placement: z.enum(['together', 'printed-later-apart', 'spread']).nullable().default(null),
  stickers: z.enum(['none', 'lowers-mrp', 'changes-details']).nullable().default(null),
  product: z.strictObject({
    category: z.enum(['general', 'food', 'cosmetic', 'electronic', 'unsupported']),
    special: z.enum(['none', 'tobacco', 'pan-masala', 'incense-sticks']),
    imported: z.boolean(),
    packedByAnotherCompany: z.boolean(),
    mayUseWhenPacked: z.boolean(),
    hasQrForDetails: z.boolean(),
    sizeMatters: z.boolean().nullable().default(null),
    goesOff: z.boolean().nullable().default(null),
  }),
  panel: z
    .discriminatedUnion('shape', [
      z.strictObject({ marking, shape: z.literal('box'), heightMm: size, widthMm: size }),
      z.strictObject({
        marking,
        shape: z.literal('cylinder'),
        heightMm: size,
        circumferenceMm: size,
      }),
      z.strictObject({ marking, shape: z.literal('other'), totalSurfaceMm2: size }),
    ])
    .nullable(),
  fields: z.strictObject({
    maker: field(party),
    packer: field(party),
    importer: field(party),
    countryOfOrigin: field(words),
    commonName: field(words),
    netQuantity: field(
      z.strictObject({
        kind: z.enum(['mass', 'volume', 'length', 'count']),
        amountMilli: whole,
        unitShown: unit,
        text: text(600),
        clearSpace: z
          .strictObject({
            aboveMm: size.nullable(),
            belowMm: size.nullable(),
            leftMm: size.nullable(),
            rightMm: size.nullable(),
            hasGraphics: z.boolean().exactOptional(),
          })
          .exactOptional(),
        contrastRatio,
      }),
    ),
    madeOn: field(z.strictObject({ month: size, year: size })),
    mrp: field(
      z.strictObject({ paise: whole, saysInclusiveOfAllTaxes: z.boolean(), contrastRatio }),
    ),
    unitPrice: field(z.strictObject({ paise: whole, per: unit })),
    consumerCare: field(
      z.strictObject({ name: text(300), address: text(600), phone: text(100), email: text(320) }),
    ),
    dimensions: field(words).default({ state: 'missing' }),
    bestBefore: field(words).default({ state: 'missing' }),
    originDot: field(
      z.strictObject({
        colour: z.enum(['green', 'red', 'brown', 'other']),
        atTopOfPanel: z.boolean().nullable(),
      }),
    ),
  }),
  otherText: text(20_000),
  inEnglishOrHindi: z.boolean().nullable(),
}) satisfies z.ZodType<LabelFacts>;

export const draftSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  packedOn: z.iso.date(),
  facts: factsSchema,
});
