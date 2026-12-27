import type { Party } from '../rules/types';
import { printed, type Flow } from './layout';
import { PIN_CODE } from './values';

const COMPANY_WORD = String.raw`(?:pvt|private|\(p\)|ltd|limited|llp|inc|co|company|corp|gmbh)\b\.?`;
const COMPANY_END = new RegExp(
  String.raw`(?:ltd|limited|llp|inc|corp|gmbh)\b\.?(?:\s*\([^)]*\))?`,
  'i',
);
const NEXT_IS_COMPANY_WORD = new RegExp(String.raw`^,?\s*${COMPANY_WORD}`, 'i');

/** Where a company name ends: at a comma, a bar or a line break that is not inside the name. */
export function endOfName(text: string): number {
  for (let i = 0; i < text.length; i++) {
    const letter = text[i];
    if (letter !== ',' && letter !== '|' && letter !== '\n') continue;
    const rest = text.slice(i + 1);
    if (letter !== '|' && NEXT_IS_COMPANY_WORD.test(rest)) continue;
    if (letter === '\n') {
      // A narrow column can break a long name, such as "Annapoorna / Foods Pvt. Ltd., Plot 18".
      const nextPiece = rest.split(/[,|\n]/)[0] ?? '';
      const isBrokenName =
        !COMPANY_END.test(text.slice(0, i)) &&
        new RegExp(`${COMPANY_END.source}$`, 'i').test(nextPiece.trim());
      if (isBrokenName) continue;
    }
    return i;
  }
  return text.length;
}

/** Where an address ends: a little after the PIN code, to include a State or country. */
export function endOfAddress(text: string, from = 0): { end: number; hasPin: boolean } {
  const pin = PIN_CODE.exec(text.slice(from));
  if (!pin) return { end: text.length, hasPin: false };
  const afterPin = from + pin.index + pin[0].length;
  const region = /^,?\s*(?:\p{L}+(?:[ ,]+\p{L}+){0,3})(?=\s*(?:[.;|\n]|$))/u.exec(
    text.slice(afterPin).split('\n')[0] ?? '',
  );
  return { end: afterPin + (region?.[0].length ?? 0), hasPin: true };
}

const TRIM = /^[\s,:;.|/-]+|[\s,:;|/-]+$/g;
export const tidy = (text: string) => text.replace(TRIM, '').replace(/\s*\|\s*/g, ', ');

/**
 * Signs before the name. With several factories, a note says which letter of the batch number stands
 * for which, as in "see first letter of batch A) Tarana Crafts, Pune B) ...". Takes the first, and
 * leaves it to the user to say whether that is the one.
 */
const SEVERAL =
  /^[\s:.|/-]*(?:(?:\(?(?:see|See|SEE|read|Read|READ|refer|Refer|REFER)(?!\p{L})[\s\S]{0,160}?)?(?<![\p{L}\d])\p{Lu}{1,2}\d?\)\s*)?/u;

/** Reads a company name and address that follow a caption. */
export function readParty(
  flow: Flow,
  captionLength: number,
): (Party & { end: number; hasPin: boolean; isOneOfSeveral: boolean }) | undefined {
  const lead = SEVERAL.exec(flow.text.slice(captionLength))?.[0] ?? '';
  const start = captionLength + lead.length;
  const nameEnd = start + endOfName(flow.text.slice(start));
  const name = tidy(printed(flow, start, nameEnd));
  if (!/[\p{L}\p{M}]{2}|(?:\p{L}\.){2}/u.test(name)) return undefined;
  const { end, hasPin } = endOfAddress(flow.text, nameEnd);
  const address = tidy(printed(flow, nameEnd, end)).replace(/\.$/, '');
  return { name, address, end, hasPin, isOneOfSeveral: lead.includes(')') };
}
