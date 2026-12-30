import { schemas, z } from '@strapi/utils';

/**
 * Multipart fields arrive as strings. These functions turn a value into the expected type, and
 * leave the schema that follows to refuse what cannot be turned.
 */
const parseJson = (value: unknown): unknown => {
  if (typeof value !== 'string') {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

export const toObject = (value: unknown): unknown => {
  const parsed = parseJson(value);

  return parsed === undefined || Object.prototype.toString.call(parsed) === '[object Object]'
    ? parsed
    : null;
};

export const toArray = (value: unknown): unknown => {
  const parsed = parseJson(value);

  return parsed === undefined || Array.isArray(parsed) ? parsed : null;
};

export const toText = (value: unknown): unknown => {
  if (value === undefined || value === null || Array.isArray(value)) {
    return value;
  }

  const text = String(value);

  return text === '[object Object]' ? value : text;
};

export const toNumber = (value: unknown): unknown => {
  if (value === undefined || typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const digits = value.replace(/\s/g, '');

    return digits === '' ? NaN : Number(digits);
  }

  return parseFloat(String(value));
};

type TypeErrorFunction = (issue: z.core.$ZodRawIssue) => string | undefined;

/**
 * Applies `toType` before the schema, also for a missing key. The schema gets the error function
 * for its type, which shows the value as it was sent.
 */
export const cast = <TSchema extends z.ZodType>(
  toType: (value: unknown) => unknown,
  type: 'array' | 'number' | 'object' | 'string',
  createSchema: (error: TypeErrorFunction) => TSchema
) =>
  schemas.dynamic<z.output<TSchema>>((original) => {
    const getMessage = schemas.ofType(type, original);
    // The error function of a schema also gets the issues of its checks, as `max()`
    const schema = createSchema((issue) =>
      issue.code === 'invalid_type' ? getMessage(issue) : undefined
    );

    return z.transform(() => toType(original)).pipe(schema as z.ZodType<unknown, unknown>);
  });
