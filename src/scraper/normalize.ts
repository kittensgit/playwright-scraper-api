import type { FieldSpec, Item, ItemValue, Price } from '../schemas/scrape.schema.js';
import type { RawItem } from './scrape-page.js';

const CURRENCY_SYMBOLS: [symbol: string, code: string][] = [
  ['£', 'GBP'],
  ['€', 'EUR'],
  ['¥', 'JPY'],
  ['₽', 'RUB'],
  ['₴', 'UAH'],
  ['₹', 'INR'],
  ['₩', 'KRW'],
  ['₺', 'TRY'],
  ['₪', 'ILS'],
  ['zł', 'PLN'],
  ['$', 'USD'],
];

const ISO_CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

export function parseNumber(raw: string): number | null {
  const match = raw.replace(/[\s  ']/g, '').match(/-?\d[\d.,]*/);
  if (!match) return null;

  let token = match[0].replace(/[.,]+$/, '');
  const hasDot = token.includes('.');
  const hasComma = token.includes(',');

  if (hasDot && hasComma) {
    const decimal = token.lastIndexOf('.') > token.lastIndexOf(',') ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    token = token.split(thousands).join('').replace(decimal, '.');
  } else if (hasComma) {
    const parts = token.split(',');
    const isThousands = parts.length > 2 || parts[1]?.length === 3;
    token = parts.join(isThousands ? '' : '.');
  } else if (hasDot) {
    const parts = token.split('.');
    if (parts.length > 2) token = parts.join('');
  }

  const value = Number(token);
  return Number.isFinite(value) ? value : null;
}

export function detectCurrency(raw: string): string | null {
  for (const code of raw.match(/\b[A-Z]{3}\b/g) ?? []) {
    if (ISO_CURRENCIES.has(code)) return code;
  }
  for (const [symbol, code] of CURRENCY_SYMBOLS) {
    if (raw.includes(symbol)) return code;
  }
  return null;
}

export function parsePrice(raw: string): Price | null {
  const amount = parseNumber(raw);
  if (amount === null) return null;
  return { amount, currency: detectCurrency(raw) };
}

export function normalizeValue(raw: string | null, field: FieldSpec): ItemValue {
  switch (field.type) {
    case 'string':
      return raw === null || raw === '' ? null : raw;
    case 'number':
      return raw === null ? null : parseNumber(raw);
    case 'price':
      return raw === null ? null : parsePrice(raw);
    case 'boolean':
      if (raw === null) return false;
      return field.match === undefined || raw.toLowerCase().includes(field.match.toLowerCase());
  }
}

export function normalizeItems(rawItems: RawItem[], fields: Record<string, FieldSpec>): Item[] {
  return rawItems.map((raw) =>
    Object.fromEntries(
      Object.entries(fields).map(([name, field]) => [name, normalizeValue(raw[name] ?? null, field)]),
    ),
  );
}
