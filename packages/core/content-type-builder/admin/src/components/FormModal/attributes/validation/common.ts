import { translatedErrors as errorsTrads } from '@strapi/admin/strapi-admin';
import snakeCase from 'lodash/snakeCase';
import toNumber from 'lodash/toNumber';
import * as z from 'zod/v4';

import { getTrad } from '../../../../utils/getTrad';

const NAME_REGEX = /^[A-Za-z][_0-9A-Za-z]*$/;

type MessageInput = { path?: PropertyKey[] };

/** An error function for a message that starts with the name of the field. */
const withPath =
  (message: string) =>
  ({ path = [] }: MessageInput) =>
    `${path.join('.')} ${message}`;

/**
 * Inputs and saved schemas may hold a value of another type, such as a number in a text input.
 * These helpers convert it before the check.
 */
const castString = <TSchema extends z.ZodType>(schema: TSchema) =>
  z.preprocess(
    (value) => (typeof value === 'number' || typeof value === 'boolean' ? String(value) : value),
    schema
  );

const parseNumber = (value: string) => {
  const digits = value.replace(/\s/g, '');

  return digits === '' ? NaN : Number(digits);
};

const castNumber = <TSchema extends z.ZodType>(schema: TSchema) =>
  z.preprocess((value) => (typeof value === 'string' ? parseNumber(value) : value), schema);

const castBoolean = <TSchema extends z.ZodType>(schema: TSchema) =>
  z.preprocess((value) => {
    if (/^(true|1)$/i.test(String(value))) {
      return true;
    }

    return /^(false|0)$/i.test(String(value)) ? false : value;
  }, schema);

const number = () => z.number({ error: withPath('must be a `number` type') });

const integer = () => number().refine(Number.isInteger, { error: withPath('must be an integer') });

/** A string that must have a value. Chain the rules after it: they skip an empty string. */
const requiredString = (...rules: z.core.$ZodCheck<string>[]) =>
  castString(
    z
      .string({ error: errorsTrads.required.id })
      .check(...rules)
      .min(1, { error: errorsTrads.required.id })
  );

/** A rule that rejects a name when the list has it. Names are compared in snake case. */
const isNotIn = (names: Array<string>, message: string) =>
  z.refine<string>(
    (value) => value === '' || !names.some((name) => snakeCase(name) === snakeCase(value)),
    { error: message }
  );

const alreadyUsedAttributeNames = (usedNames: Array<string>) =>
  isNotIn(usedNames, errorsTrads.unique.id);

const getUsedContentTypeAttributeNames = (
  ctShema: { attributes?: Record<string, unknown> },
  isEdition: boolean,
  attributeNameToEdit: string
) => {
  const attributes = ctShema?.attributes ?? {};

  return Object.keys(attributes).filter((attr) => {
    if (isEdition) {
      return attr !== attributeNameToEdit;
    }

    return true;
  });
};

const isNameAllowed = (reservedNames: Array<string>) =>
  isNotIn(reservedNames, getTrad('error.attributeName.reserved-name'));

const isBigInteger = (error?: string) =>
  castString(
    z
      .string()
      .regex(/^-?\d*$/, { error: error ?? withPath('must match the following: "/^-?\\d*$/"') })
      .nullish()
  );

const positiveInteger = () =>
  integer().refine((value) => value > 0, { error: getTrad('error.validation.positive') });

const validators = {
  default: () => castString(z.string().nullish()),
  max: () => castNumber(integer().nullish()),
  min: () => castNumber(integer().nullish()),
  number: () => castNumber(number().optional()),
  integer: () => castNumber(integer().optional()),
  maxLength: () => castNumber(positiveInteger().nullish()),
  maxLengthString: () =>
    castNumber(
      positiveInteger()
        .max(255, { error: 'Maximum length for short text fields is 255 characters' })
        .nullish()
    ),
  minLength: () =>
    castNumber(
      integer()
        .min(1, { error: withPath('must be greater than or equal to 1') })
        .nullish()
    ),
  name(usedNames: Array<string>, reservedNames: Array<string>, regex = NAME_REGEX) {
    return requiredString(
      alreadyUsedAttributeNames(usedNames),
      isNameAllowed(reservedNames),
      z.regex(regex, { error: errorsTrads.regex.id })
    );
  },
  required: () => castBoolean(z.boolean().optional()),
  type: () => requiredString(),
  unique: () => castBoolean(z.boolean().nullish()),
  regex: () =>
    castString(
      z
        .string()
        .refine(
          (value) => {
            try {
              new RegExp(value);
              return true;
            } catch {
              return false;
            }
          },
          { error: getTrad('error.validation.regex') }
        )
        .nullish()
    ),
};

/**
 * A rule for the whole form: `minKey` is not above `maxKey`. It runs even when another field is
 * invalid, so that all errors show at once.
 */
const isMinNotAboveMax = (minKey = 'min', maxKey = 'max', { skipZeroMin = false } = {}) =>
  z.superRefine<Record<string, unknown>>(
    (values, ctx) => {
      const { [minKey]: min, [maxKey]: max } = values;

      const hasMin = skipZeroMin ? Boolean(min) : min !== undefined && min !== null;

      // An empty value or 0 as the maximum means no limit
      if (!hasMin || !max || Number.isNaN(toNumber(min))) {
        return;
      }

      if (!(toNumber(max) >= toNumber(min))) {
        ctx.addIssue({
          code: 'custom',
          path: [minKey],
          message: getTrad('error.validation.minSupMax'),
          input: min,
        });
      }
    },
    { when: () => true }
  );

const createTextShape = (usedAttributeNames: Array<string>, reservedNames: Array<string>) => ({
  name: validators.name(usedAttributeNames, reservedNames),
  type: validators.type(),
  default: validators.default(),
  unique: validators.unique(),
  required: validators.required(),
  maxLength: validators.maxLength(),
  minLength: validators.minLength(),
  regex: validators.regex(),
});

const createStringShape = (usedAttributeNames: Array<string>, reservedNames: Array<string>) => ({
  ...createTextShape(usedAttributeNames, reservedNames),
  maxLength: validators.maxLengthString(),
});

export {
  castBoolean,
  castString,
  createStringShape,
  createTextShape,
  getUsedContentTypeAttributeNames,
  isBigInteger,
  isMinNotAboveMax,
  isNameAllowed,
  isNotIn,
  NAME_REGEX,
  requiredString,
  validators,
  withPath,
};
