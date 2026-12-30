import { schemas, strings, z } from '@strapi/utils';
import _ from 'lodash';

const { withPath } = schemas;

const positiveInteger = () =>
  z
    .number()
    .refine(Number.isInteger, { error: withPath('must be an integer') })
    .refine((value) => value > 0, { error: withPath('must be a positive number') });

export const validators = {
  required: z.boolean().optional(),
  unique: z.boolean().optional(),
  minLength: positiveInteger().optional(),
  maxLength: positiveInteger(),
};

/**
 * A string from a list that is only known at runtime. The list may be empty. A value of a wrong type
 * gets both messages, so API clients always see the allowed values.
 */
export const oneOf = (
  values: ReadonlyArray<unknown>,
  schema: z.ZodType<string | null> = z.string()
) =>
  schema.refine((value) => values.includes(value), {
    error: withPath(`must be one of the following values: ${_.uniq(values).join(', ')}`),
    when: ({ value }) => value !== undefined,
  });

export const NAME_REGEX = /^[A-Za-z][_0-9A-Za-z]*$/;
export const COLLECTION_NAME_REGEX = /^[A-Za-z][-_0-9A-Za-z]*$/;
export const CATEGORY_NAME_REGEX = /^[A-Za-z][-_0-9A-Za-z]*$/;
export const ICON_REGEX = /^[A-Za-z0-9][-A-Za-z0-9]*$/;
export const UID_REGEX = /^[A-Za-z0-9-_.~]*$/;
export const KEBAB_BASE_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Fully-qualified content-type uid: `api::a.a` / `plugin::p.p` / `strapi::x` / `admin::x`.
export const CONTENT_TYPE_UID_REGEX = /^((strapi|admin)::[\w-]+|(api|plugin)::[\w-]+\.[\w-]+)$/;

const matches = (regex: RegExp, message: string) =>
  z.refine<string>((value) => value === '' || regex.test(value), { error: withPath(message) });

export const isValidName = matches(NAME_REGEX, `must match the following regex: ${NAME_REGEX}`);

export const isValidIcon = matches(
  ICON_REGEX,
  'is not a valid icon name. Make sure your icon name starts with an alphanumeric character and only includes alphanumeric characters or dashes.'
);

export const isValidCategoryName = matches(
  CATEGORY_NAME_REGEX,
  'must start with a letter and only contain letters, numbers, dashes and underscores'
);

export const isValidCollectionName = matches(
  COLLECTION_NAME_REGEX,
  `must match the following regex: ${COLLECTION_NAME_REGEX}`
);

/** Runs even when the attribute itself has errors, so that all of them are reported at once. */
export const isValidKey = (key: string) =>
  z.refine<unknown>(() => NAME_REGEX.test(key), {
    error: `Attribute name '${key}' must match the following regex: ${NAME_REGEX}`,
    when: () => true,
  });

export const isValidEnum = z.refine<string>(
  (value) => value === '' || !strings.startsWithANumber(value),
  { error: withPath('should not start with number') }
);

export const areEnumValuesUnique = z.refine<unknown[]>(
  (values) => new Set(values).size === values.length,
  {
    error: withPath('cannot contain duplicate values'),
    // Runs even when an item is invalid
    when: ({ value }) => Array.isArray(value),
  }
);

export const isValidRegExpPattern = z.refine<string>(
  (value) => value === '' || !!new RegExp(value),
  { error: withPath('must be a valid RexExp pattern string') }
);

export const isValidDefaultJSON = z.refine<unknown>(
  (value) => {
    if (value === undefined || _.isNumber(value) || _.isNull(value) || _.isObject(value)) {
      return true;
    }

    try {
      JSON.parse(value as string);

      return true;
    } catch {
      return false;
    }
  },
  { error: withPath('is not a valid JSON') }
);
