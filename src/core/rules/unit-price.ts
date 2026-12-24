import type { NetQuantity, QuantityKind, QuantityUnit, UnitPrice } from './types';

export type KnownUnit = Exclude<QuantityUnit, 'other'>;

/** Size of each unit in the thousandths used by `NetQuantity.amountMilli`. */
export const UNIT_MILLI: Record<KnownUnit, number> = {
  g: 1_000,
  kg: 1_000_000,
  ml: 1_000,
  L: 1_000_000,
  cm: 1_000,
  m: 100_000,
  piece: 1_000,
};

const UNITS: Record<QuantityKind, { small: KnownUnit; large?: KnownUnit }> = {
  mass: { small: 'g', large: 'kg' },
  volume: { small: 'ml', large: 'L' },
  length: { small: 'cm', large: 'm' },
  count: { small: 'piece' },
};

/**
 * Units the rules allow for a quantity: the small one below 1 kg, 1 L or 1 m and the large one above.
 * At exactly that amount both are returned.
 */
export function allowedUnits({ kind, amountMilli }: NetQuantity): KnownUnit[] {
  const { small, large } = UNITS[kind];
  if (!large || amountMilli < UNIT_MILLI[large]) return [small];
  return amountMilli === UNIT_MILLI[large] ? [small, large] : [large];
}

/** True for one whole unit, such as one piece, where the unit price would equal the MRP. */
export function isOneUnit(quantity: NetQuantity): boolean {
  const [unit, other] = allowedUnits(quantity);
  return !other && unit !== undefined && quantity.amountMilli === UNIT_MILLI[unit];
}

/** The unit price in paise, rounded to the nearest paisa. Uses BigInt so large amounts stay exact. */
export function expectedUnitPricePaise(
  mrpPaise: number,
  quantity: NetQuantity,
  per: KnownUnit,
): number {
  const total = BigInt(mrpPaise) * BigInt(UNIT_MILLI[per]);
  const amount = BigInt(quantity.amountMilli);
  return Number((2n * total + amount) / (2n * amount));
}

/** Whether a printed unit price matches the MRP. Either rounding is accepted at exactly half a paisa. */
export function isUnitPriceCorrect(
  mrpPaise: number,
  quantity: NetQuantity,
  shown: UnitPrice,
): boolean {
  const { small, large } = UNITS[quantity.kind];
  if (shown.per !== small && shown.per !== large) return false;

  const amount = BigInt(quantity.amountMilli);
  const difference =
    BigInt(shown.paise) * amount - BigInt(mrpPaise) * BigInt(UNIT_MILLI[shown.per]);
  return 2n * (difference < 0n ? -difference : difference) <= amount;
}
