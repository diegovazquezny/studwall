import { describe, expect, it } from 'vitest';
import { formatLength, parseLength } from './units';

describe('formatLength', () => {
  it.each([
    [0, '0"'],
    [0.75, '3/4"'],
    [1.5, '1 1/2"'],
    [12, "1'"],
    [92.625, `7' 8 5/8"`],
    [97.125, `8' 1 1/8"`],
    [11.99, "1'"],
    [-3.5, '-3 1/2"'],
  ])('%s -> %s', (inches, text) => {
    expect(formatLength(inches)).toBe(text);
  });
});

describe('parseLength', () => {
  it.each([
    [`8' 1 1/8"`, 97.125],
    [`8'-1 1/8"`, 97.125],
    ['97.125', 97.125],
    ['8ft 2in', 98],
    ['8 feet', 96],
    ['8f 2', 98],
    ['8ft2', 98],
    ["7'6", 90],
    ["8.5'", 102],
    ["8 1/2'", 102],
    ['5 1/2', 5.5],
    ['3/4"', 0.75],
    ['.75', 0.75],
    ['8\u2019 2\u201d', 98],
    ['-2', -2],
  ])('%s -> %s', (text, inches) => {
    expect(parseLength(text)).toBeCloseTo(inches, 6);
  });

  it.each(['', 'abc', "8' x", '1/0', '1 2 3'])('rejects %j', (text) => {
    expect(parseLength(text)).toBeNull();
  });

  it.each([
    ['8', 96],
    ['8.5', 102],
    ['8 1/2', 102],
    ['30"', 30],
    [`8' 2`, 98],
  ])('in a field set to feet, %s -> %s', (text, inches) => {
    expect(parseLength(text, 'ft')).toBeCloseTo(inches, 6);
  });

  it('shows whole lengths in inches when asked', () => {
    expect(formatLength(97.125, 'in')).toBe('97 1/8"');
    expect(formatLength(144, 'in')).toBe('144"');
  });

  it('reads back everything it writes', () => {
    for (let s = 0; s < 4000; s += 7) {
      for (const unit of ['in', 'ft'] as const) {
        expect(parseLength(formatLength(s / 16, unit), unit)).toBeCloseTo(s / 16, 6);
      }
    }
  });
});
