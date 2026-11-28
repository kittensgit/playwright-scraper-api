import { z } from 'zod';
import { BadGatewayError } from '../errors.js';
import { PriceSchema, type FieldSpec, type FieldType, type Item } from '../schemas/scrape.schema.js';
import type { RawItem } from './scrape-page.js';

const MAX_REPORTED_ISSUES = 20;

const valueSchemas: Record<FieldType, z.ZodType> = {
  string: z.string(),
  number: z.number(),
  boolean: z.boolean(),
  price: PriceSchema,
};

export function buildItemSchema(fields: Record<string, FieldSpec>) {
  return z.object(
    Object.fromEntries(
      Object.entries(fields).map(([name, field]) => {
        const schema = valueSchemas[field.type];
        return [name, field.optional ? schema.nullable() : schema];
      }),
    ),
  );
}

export function validateItems(items: Item[], rawItems: RawItem[], fields: Record<string, FieldSpec>): Item[] {
  const result = z.array(buildItemSchema(fields)).safeParse(items);
  if (result.success) return items;

  const details = result.error.issues.slice(0, MAX_REPORTED_ISSUES).map((issue) => {
    const [index, name] = issue.path as [number, string];
    const raw = rawItems[index]?.[name] ?? null;
    const type = fields[name]?.type;

    return { path: `items.${index}.${name}`, message: describeProblem(name, raw, type) };
  });

  throw new BadGatewayError(
    'Scraped data does not match the expected shape (the page layout may have changed)',
    details,
  );
}

function describeProblem(name: string, raw: string | null, type: FieldType | undefined): string {
  if (raw === null) return `Required field "${name}" was not found on the page`;
  if (raw === '') return `Required field "${name}" is empty`;
  return `Could not parse "${raw}" as ${type}`;
}
