/** Every length in the app is stored in inches. This module converts to and from text. */

/** How a field shows its length, and what a plain number typed into it means. */
export type Unit = 'in' | 'ft';

const SIXTEENTHS = 16;

export function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Rounds to the nearest 1/16", the finest mark on a tape measure. */
export function toTape(value: number): number {
  return roundTo(value, 1 / SIXTEENTHS);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function formatInches(sixteenths: number): string {
  const whole = Math.floor(sixteenths / SIXTEENTHS);
  const rest = sixteenths % SIXTEENTHS;
  if (rest === 0) return `${whole}`;
  const d = gcd(rest, SIXTEENTHS);
  const fraction = `${rest / d}/${SIXTEENTHS / d}`;
  return whole === 0 ? fraction : `${whole} ${fraction}`;
}

/** 97.125 -> 8' 1 1/8", or 97 1/8" in inches */
export function formatLength(inches: number, unit: Unit = 'ft'): string {
  const total = Math.round(Math.abs(inches) * SIXTEENTHS);
  const sign = inches < 0 && total > 0 ? '-' : '';
  if (unit === 'in') return `${sign}${formatInches(total)}"`;
  const feet = Math.floor(total / (12 * SIXTEENTHS));
  const rest = total - feet * 12 * SIXTEENTHS;
  if (feet === 0) return `${sign}${formatInches(rest)}"`;
  if (rest === 0) return `${sign}${feet}'`;
  return `${sign}${feet}' ${formatInches(rest)}"`;
}

const NUMBER = String.raw`(?:(\d+)[\s-]+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d*\.\d+|\d+\.?))`;
const LENGTH = new RegExp(`^(?:${NUMBER}\\s*')?[\\s-]*(?:${NUMBER}\\s*"?)?$`);

function readNumber(groups: (string | undefined)[]): number | null {
  const [whole, num, den, num2, den2, decimal] = groups;
  if (whole !== undefined) return Number(whole) + Number(num) / Number(den);
  if (num2 !== undefined) return Number(num2) / Number(den2);
  if (decimal !== undefined) return Number(decimal);
  return null;
}

/**
 * Reads what people actually type: 8' 1 1/8", 8ft 2in, 97.125, 5 1/2, 7'6.
 * A number with no foot or inch mark is in `unit`. Returns null if it isn't a length.
 */
export function parseLength(text: string, unit: Unit = 'in'): number | null {
  const clean = text
    .trim()
    .toLowerCase()
    .replace(/[\u201c\u201d\u2033]|''/g, '"')
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/\s*(?:feet|foot|ft|f)\b\.?|(?<=\d)\s*ft?(?=\s*\d)/g, "'")
    .replace(/\s*(?:inches|inch|in)\b\.?/g, '"');
  if (clean === '') return null;

  const negative = clean.startsWith('-');
  const match = LENGTH.exec(negative ? clean.slice(1).trim() : clean);
  if (!match) return null;
  const feet = readNumber(match.slice(1, 7));
  const inches = readNumber(match.slice(7, 13));
  if (feet === null && inches === null) return null;
  const bare = !/['"]/.test(clean);
  const total =
    bare && unit === 'ft' ? (inches ?? 0) * 12 : (feet ?? 0) * 12 + (inches ?? 0);
  if (!Number.isFinite(total)) return null;
  return negative ? -total : total;
}
