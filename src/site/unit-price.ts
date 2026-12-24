import {
  allowedUnits,
  expectedUnitPricePaise,
  isOneUnit,
  rupees,
  UNIT_MILLI,
  type KnownUnit,
  type NetQuantity,
} from '../core/rules';

const KINDS: Record<KnownUnit, NetQuantity['kind']> = {
  g: 'mass',
  kg: 'mass',
  ml: 'volume',
  L: 'volume',
  cm: 'length',
  m: 'length',
  piece: 'count',
};

/** Reads a plain number with up to `decimals` places, in whole steps of the last place. */
function readSteps(text: string, decimals: number): number | undefined {
  const [, whole, part = ''] = /^(\d{1,7})(?:\.(\d+))?$/.exec(text.trim()) ?? [];
  if (whole === undefined || part.length > decimals) return undefined;
  return Number(whole + part.padEnd(decimals, '0')) || undefined;
}

export interface UnitPriceAnswer {
  /** One price, or two at exactly 1 kg, 1 L or 1 m, where the rule names neither. */
  prices: string[];
  isNeeded: boolean;
  /** How the net quantity should be written, when the unit given is not the right one. */
  writeAs?: string;
}

/** The unit price to print. `undefined` until both numbers make sense. */
export function unitPriceFor(
  price: string,
  amount: string,
  unit: KnownUnit,
): UnitPriceAnswer | undefined {
  const paise = readSteps(price, 2);
  const thousandths = readSteps(amount, 3);
  if (!paise || !thousandths) return undefined;
  const amountMilli = (thousandths * UNIT_MILLI[unit]) / 1000;
  const quantity: NetQuantity = { kind: KINDS[unit], amountMilli, unitShown: unit, text: '' };
  const units = allowedUnits(quantity);
  const [first] = units;
  return {
    prices: units.map(
      (per) => `${rupees(expectedUnitPricePaise(paise, quantity, per))} per ${per}`,
    ),
    isNeeded: !isOneUnit(quantity),
    ...(first &&
      !units.includes(unit) && { writeAs: `${amountMilli / UNIT_MILLI[first]} ${first}` }),
  };
}
