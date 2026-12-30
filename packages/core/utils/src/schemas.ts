/**
 * Zod schemas for what Strapi validates in many places. Exported as `schemas` from `@strapi/utils`.
 */
import * as z from 'zod/v4';

import { EMAIL_REGEX } from './email-regex';
import { formatIssuePath, notTypeMessage } from './validators';

type MessageInput = { path?: readonly PropertyKey[]; input?: unknown };

/** An error function for a message that starts with the path of the value. */
const withPath =
  (message: string) =>
  ({ path }: MessageInput) =>
    `${formatIssuePath(path) || 'this'} ${message}`;

/**
 * The error function of a custom type, with the messages that built-in types have. Pass the
 * original input when the schema casts it.
 */
const ofType =
  (type: string, originalInput?: unknown) =>
  ({ path, input }: MessageInput) => {
    const label = formatIssuePath(path) || 'this';

    return input === undefined
      ? `${label} is a required field`
      : notTypeMessage(label, type, input, originalInput ?? input);
  };

/** A string that is not empty. */
const requiredString = () => z.string().min(1, { error: withPath('is a required field') });

/** An array of any items. */
const anyArray = () => z.array(z.any());

/**
 * An object with any content, returned as is: `z.looseObject({})` would copy it, and lose the
 * prototype of a class instance. Functions are objects too, as in a module that exports a function.
 */
const anyObject = () =>
  z.custom<Record<string, any>>(
    (value) =>
      typeof value === 'function' || Object.prototype.toString.call(value) === '[object Object]',
    { error: ofType('object') }
  );

const anyFunction = () =>
  z.custom<(...args: any[]) => any>((value) => typeof value === 'function', {
    error: withPath('is not a function'),
  });

/** A database id or a document id. */
const strapiID = () =>
  z.custom<string | number>(
    (value) =>
      typeof value === 'string' ||
      (typeof value === 'number' && Number.isInteger(value) && value >= 0),
    { error: ofType('strapiID') }
  );

/** Passes an empty string: chain it after `requiredString()` for a required email. */
const isEmail = (value: string) => value === '' || EMAIL_REGEX.test(value);

const email = () => z.string().refine(isEmail, { error: withPath('must be a valid email') });

/**
 * Any value, also a key that is missing from its object: chain a `refine()` or a `check()` that must
 * run for it. Zod rejects a missing key itself for `z.any()`, and ignores the issues of one for
 * `z.any().optional()`.
 */
const anyInput = () => z.transform<any, any>((value) => value);

/** Inside a check, validates `value` with another schema and takes over its value and issues. */
const runSchema = (
  payload: z.core.ParsePayload,
  schema: z.ZodType,
  value: unknown = payload.value
): void | Promise<void> => {
  const merge = (result: z.core.ParsePayload) => {
    payload.value = result.value;
    payload.issues.push(...result.issues);
  };

  const result = schema._zod.run({ value, issues: [] }, { async: true });

  return result instanceof Promise ? result.then(merge) : merge(result);
};

/**
 * Picks the schema from the value, as a union does, but reports the issues of the picked schema
 * only. The builder may return a schema with async checks. It also runs for a key that is missing
 * from an object, with `undefined`.
 */
const dynamic = <TOutput = any>(builder: (value: any) => z.ZodType): z.ZodType<TOutput> =>
  anyInput().check((payload) =>
    runSchema(payload, builder(payload.value))
  ) as unknown as z.ZodType<TOutput>;

/**
 * A check for `z.array().check()`: no two items hold the same value at `property`. It reports each
 * item that shares its value.
 */
const uniqueProperty =
  <TItem>(property: keyof TItem & string, message: string) =>
  ({ value: items, issues }: z.core.ParsePayload<TItem[]>) => {
    items.forEach((item, index) => {
      if (items.filter((other) => other?.[property] === item?.[property]).length > 1) {
        issues.push({
          code: 'custom',
          input: item?.[property],
          path: [index, property],
          message,
          continue: true,
        });
      }
    });
  };

export {
  anyArray,
  anyFunction,
  anyInput,
  anyObject,
  dynamic,
  email,
  isEmail,
  ofType,
  requiredString,
  runSchema,
  strapiID,
  uniqueProperty,
  withPath,
};
