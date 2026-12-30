import { schemas, z } from '@strapi/utils';

type ValueType = 'string' | 'number' | 'boolean' | 'object' | 'array' | 'mixed';

type ErrorMessage = string | ReturnType<typeof schemas.withPath>;

interface FieldOptions {
  type: ValueType;
  /** Checks a value of the right type. Not called for `undefined` and `null`. */
  schema?: z.ZodType;
  /** Reads the submitted value. By default, it casts to the type as `CASTS` says. */
  cast?: (value: unknown) => unknown;
  /** Replaces a missing value. It is not cast. */
  getDefault?: () => unknown;
  /** The message of a value that is missing, also after the default. None: it can be missing. */
  missing?: ErrorMessage;
  /** Accepts `null`. */
  nullable?: boolean;
  /** The message of `null` when it is not accepted. By default, that it has the wrong type. */
  isNull?: ErrorMessage;
}

const parseJSON = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const isOfType = (type: ValueType, value: unknown): boolean => {
  switch (type) {
    case 'string':
    case 'boolean':
      return typeof value === type;
    case 'number':
      return typeof value === 'number' && !Number.isNaN(value);
    case 'array':
      return Array.isArray(value);
    case 'object':
      return Object.prototype.toString.call(value) === '[object Object]';
    default:
      return true;
  }
};

/** API clients can send `"1"` for a number, or a list as a JSON string: these casts read them. */
const CASTS: Record<ValueType, (value: unknown) => unknown> = {
  string: (value) =>
    value === null || typeof value === 'string' || isOfType('object', value) || Array.isArray(value)
      ? value
      : String(value),
  number(value) {
    if (value === null || isOfType('number', value)) {
      return value;
    }

    if (typeof value !== 'string') {
      return Number.parseFloat(String(value));
    }

    const digits = value.replace(/\s/g, '');

    return digits === '' ? NaN : Number(digits);
  },
  boolean(value) {
    if (/^(true|1)$/i.test(String(value))) {
      return true;
    }

    return /^(false|0)$/i.test(String(value)) ? false : value;
  },
  object(value) {
    const parsed = typeof value === 'string' ? parseJSON(value) : value;

    return isOfType('object', parsed) ? parsed : null;
  },
  array(value) {
    const parsed = typeof value === 'string' ? parseJSON(value) : value;

    return Array.isArray(parsed) ? parsed : null;
  },
  mixed: (value) => value,
};

const noCast = CASTS.mixed;

/** `abort: false` lets the parent run its own checks too, so all errors are reported at once. */
const invalid = (error: ErrorMessage) => z.custom(() => false, { error, abort: false });

/**
 * Picks the schema of a value, as `schemas.dynamic` does. If the builder throws, the validation
 * rejects like an async check does. Zod would otherwise stop at once and leave the pending checks of
 * the other fields without a handler.
 */
const lazy = (
  builder: (value: any) => z.ZodType,
  getValue: (value: unknown) => unknown = noCast
): z.ZodType =>
  schemas.anyInput().check((payload) => {
    try {
      const schema = builder(payload.value);

      return schemas.runSchema(payload, schema, getValue(payload.value));
    } catch (error) {
      return Promise.reject(error);
    }
  });

const anyValue = z.any();

/**
 * The schema of one field, which can be missing from its object: reads the submitted value, applies the default, then checks presence,
 * type and `schema`.
 */
const field = ({
  type,
  schema = anyValue,
  cast = CASTS[type],
  getDefault,
  missing,
  nullable = false,
  isNull,
}: FieldOptions): z.ZodType =>
  schemas.anyInput().check((payload) => {
    const { value: original } = payload;
    let value = original === undefined ? undefined : cast(original);

    if (value === undefined) {
      value = getDefault?.();
    }

    payload.value = value;

    const pick = (): z.ZodType => {
      if (value === undefined) {
        return missing ? invalid(missing) : anyValue;
      }

      if (value === null) {
        return nullable ? anyValue : invalid(isNull ?? schemas.ofType(type, original));
      }

      return isOfType(type, value) ? schema : invalid(schemas.ofType(type, original));
    };

    try {
      return schemas.runSchema(payload, pick(), value);
    } catch (error) {
      return Promise.reject(error);
    }
  });

export { field, invalid, lazy, noCast };
export type { FieldOptions, ValueType };
