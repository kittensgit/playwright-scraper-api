import { expect, test } from '@playwright/test';
import { normalizeValue, parseNumber, parsePrice } from '../../src/scraper/normalize.js';

test.describe('parseNumber', () => {
  const cases: [raw: string, expected: number | null][] = [
    ['42', 42],
    ['-3.5', -3.5],
    ['1,299', 1299],
    ['1,299.50', 1299.5],
    ['1.299,50', 1299.5],
    ['12,5', 12.5],
    ['1 299,50', 1299.5],
    ['1 299', 1299],
    ['1.000.000', 1000000],
    ["1'299.95", 1299.95],
    ['Rating: 4.5 / 5', 4.5],
    ['Total: 15.', 15],
    ['N/A', null],
    ['', null],
  ];

  for (const [raw, expected] of cases) {
    test(`"${raw}" → ${expected}`, () => {
      expect(parseNumber(raw)).toBe(expected);
    });
  }
});

test.describe('parsePrice', () => {
  const cases: [raw: string, expected: ReturnType<typeof parsePrice>][] = [
    ['£51.77', { amount: 51.77, currency: 'GBP' }],
    ['$1,299.00', { amount: 1299, currency: 'USD' }],
    ['1 299,50 €', { amount: 1299.5, currency: 'EUR' }],
    ['12.00 PLN', { amount: 12, currency: 'PLN' }],
    ['CAD 15', { amount: 15, currency: 'CAD' }],
    ['1 500 ₽', { amount: 1500, currency: 'RUB' }],
    ['99.90', { amount: 99.9, currency: null }],
    ['Free', null],
  ];

  for (const [raw, expected] of cases) {
    test(`"${raw}" → ${JSON.stringify(expected)}`, () => {
      expect(parsePrice(raw)).toEqual(expected);
    });
  }
});

test.describe('normalizeValue', () => {
  const field = (type: 'string' | 'number' | 'boolean' | 'price', match?: string) => ({
    type,
    match,
    optional: false,
  });

  test('string: empty text becomes null', () => {
    expect(normalizeValue('Hello', field('string'))).toBe('Hello');
    expect(normalizeValue('', field('string'))).toBeNull();
    expect(normalizeValue(null, field('string'))).toBeNull();
  });

  test('boolean without match: true when the element exists', () => {
    expect(normalizeValue('anything', field('boolean'))).toBe(true);
    expect(normalizeValue('', field('boolean'))).toBe(true);
    expect(normalizeValue(null, field('boolean'))).toBe(false);
  });

  test('boolean with match: case-insensitive substring check', () => {
    expect(normalizeValue('In stock', field('boolean', 'in stock'))).toBe(true);
    expect(normalizeValue('Out of stock', field('boolean', 'In stock'))).toBe(false);
    expect(normalizeValue(null, field('boolean', 'In stock'))).toBe(false);
  });
});
