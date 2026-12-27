import type { ConsumerCare } from '../rules/types';
import { printed, type Flow } from './layout';
import { endOfAddress, endOfName, tidy } from './party';
import { hindi } from './text';
import { readEmail, readPhone, type Read } from './values';

const ROLE =
  /(?:manager|officer|executive|cell|department|dept\.?|proprietor|desk|team|head|in-?charge)(?!\p{L})(?:\s*[-,]\s*(?:consumer|customer)\s+\p{L}+)?/iu;
/** Words before a role that are not part of it, as in "write to our Customer Care Manager". */
const NOT_IN_ROLE =
  /^(?:to|contact|our|write|call|or|at|please|for|query|complaints?|feedback|and)$/i;
const OFFICE = /(?:consumer|customer|cust\.?)\s*(?:care|support|help\s?line|services?|relations?)/i;
const HINDI_OFFICE = new RegExp(
  `(?:${hindi('ग्राहक', 'उपभोक्ता')})(?:${hindi('सेवा', 'सहायता')})`,
  'u',
);
const PERSON = /^[\s:,.-]*((?:mr|mrs|ms|dr|shri|smt)\.?\s[^,|\n]+)/i;
/** Words between a caption and a company name, as in "For complaints contact: Tarana Crafts". */
const LEAD_IN = /^[\s:,.-]*(?:(?:please\s+)?(?:contact|write to|call)(?!\p{L})[\s:,.-]*)?/iu;
const IS_COMPANY = /^\p{L}[^\d@]{2,}$/u;
const NOT_COMPANY =
  /^(?:at|to|on|or|and|the|us|our|ph|phone|tel|telephone|call|mob|mobile|toll|e-?mail|plot|shop|no)(?!\p{L})|address/iu;
const SAME_ADDRESS =
  /(?:above|same|given|manufacturer's|importer's|maker's)[^.;\n]*address|address[^.;\n]*above/i;
/** The company that sells it, whose address is not one of the details that are looked for. */
const OF_SELLER = /market|mktd|brand|own(?:er|ed)|sold|re(?:gd|gistered)/i;
/** "Contact us at the above marketed by address", "write to Customer Care at Regd. Office". */
const REFERENCE =
  /(?:(?<!\p{L})(?:at|to)\s+(?:the\s+|our\s+)?|:\s*)(?:["“”']\s*)?(?:above|same|given|manufactured|manufacturer|mfg|importer|imported|marketed|mktd|brand\s*own|regd|registered)[^.;\n]{0,40}?\.?\s*(?:add?ress?|office)(?!\p{L})(?!\s*:)/iu;

/** Where a pack says that the address is one that it already gives, in its own words. */
export function readReference(text: string): Read<string> | undefined {
  const match = REFERENCE.exec(text);
  if (!match) return undefined;
  const value = tidy(match[0].replace(/["“”]/g, ''));
  return { value, start: match.index, end: match.index + match[0].length };
}

/** Reads the name, address, phone and email of a consumer care contact. */
export function readContact(
  flow: Flow,
  captionLength: number,
  known: { maker: string; importer: string },
): { value: ConsumerCare; end: number } {
  const { text } = flow;
  const email = readEmail(text);
  const phone = readPhone(text);
  const name = findName(text, captionLength);

  const addressStart = Math.max(name.end, captionLength);
  const { end, hasPin } = endOfAddress(text, addressStart);
  const isAddressFirst = [email?.start, phone?.start].every((at) => at === undefined || at >= end);
  const same = SAME_ADDRESS.exec(text);
  let address = '';
  if (hasPin && isAddressFirst) {
    address = tidy(printed(flow, addressStart, end)).replace(/^(?:at|to|no)[\s:]+/i, '');
  } else if (same && !OF_SELLER.test(same[0])) {
    address = /importer/i.test(same[0]) ? known.importer : known.maker;
  }

  const ends = [
    captionLength,
    name.end,
    address === '' || same ? 0 : end,
    same ? same.index + same[0].length : 0,
    phone?.end ?? 0,
    email?.end ?? 0,
  ];
  return {
    value: {
      name: tidy(printed(flow, name.start, name.end)),
      address,
      // A number split over two lines after a hyphen.
      phone: phone ? printed(flow, phone.start, phone.end).replace(/- /g, '-') : '',
      email: email ? printed(flow, email.start, email.end).replace(/ /g, '') : '',
    },
    end: Math.max(...ends),
  };
}

/** The person or office to contact: a role, a named person, or the caption itself. */
function findName(text: string, captionLength: number): { start: number; end: number } {
  const role = ROLE.exec(text);
  if (role) {
    const before = text.slice(0, role.index);
    const words = /(?:[\p{L}'.]+[ \n]+){0,4}$/u.exec(before)?.[0] ?? '';
    const pieces = words.split(/(?<=\s)/);
    const from = pieces.findLastIndex(
      (word) => NOT_IN_ROLE.test(word.trim()) || /[.]\s$/.test(word),
    );
    const kept = pieces.slice(from + 1).join('');
    return { start: role.index - kept.length, end: role.index + role[0].length };
  }
  const person = PERSON.exec(text.slice(captionLength));
  if (person) {
    const end = captionLength + person[0].length;
    return { start: end - (person[1] as string).length, end };
  }
  const office = OFFICE.exec(text) ?? HINDI_OFFICE.exec(text);
  if (office) return { start: office.index, end: office.index + office[0].length };

  const lead = LEAD_IN.exec(text.slice(captionLength))?.[0].length ?? 0;
  const start = captionLength + lead;
  const company = text.slice(start, start + endOfName(text.slice(start)));
  return IS_COMPANY.test(company) && !NOT_COMPANY.test(company)
    ? { start, end: start + company.length }
    : { start: captionLength, end: captionLength };
}
