import { intlError, isEmail, translatedErrors } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

import { DOCUMENT_META_FIELDS } from '../constants/attributes';

import type { ComponentsDictionary, Schema } from '../hooks/useDocument';

type Attributes = Schema['attributes'];
type Attribute = Attributes[string];

interface ValidationOptions {
  status: 'draft' | 'published' | null;
  removedAttributes?: string[];
  /**
   * Checks the values as they are. By default they are cast first: `"1"` passes as a number, and a
   * missing component becomes `null`.
   */
  strict?: boolean;
}

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

interface MessageInput {
  path?: readonly PropertyKey[];
  input?: unknown;
}

type Message = string | ((issue: MessageInput) => string);

const withPath =
  (message: string) =>
  ({ path = [] }: MessageInput) => {
    const label = path.reduce<string>((name, key) => {
      if (typeof key === 'number') {
        return `${name}[${key}]`;
      }

      return name === '' ? String(key) : `${name}.${String(key)}`;
    }, '');

    return `${label || 'this'} ${message}`;
  };

const printValue = (value: unknown) =>
  typeof value === 'string' || (typeof value === 'object' && value !== null)
    ? JSON.stringify(value)
    : String(value);

const isMissing = (value: unknown): value is null | undefined =>
  value === null || value === undefined;

const REQUIRED = intlError(translatedErrors.required);

/** The message of a value that is missing, or that has a wrong type. */
const typeError =
  (type: string, missing?: string) =>
  (issue: MessageInput): string => {
    if (missing && isMissing(issue.input)) {
      return missing;
    }

    if (issue.input === undefined) {
      return withPath('is a required field')(issue);
    }

    return withPath(
      `must be a \`${type}\` type, but the final value was: \`${printValue(issue.input)}\`.`
    )(issue);
  };

/* -------------------------------------------------------------------------------------------------
 * Casts
 * -----------------------------------------------------------------------------------------------*/

const parseJSON = (value: unknown): unknown => {
  if (typeof value !== 'string') {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const isObject = (value: unknown) => Object.prototype.toString.call(value) === '[object Object]';

const castString = (value: unknown) => {
  if (isMissing(value) || typeof value === 'string' || Array.isArray(value) || isObject(value)) {
    return value;
  }

  return String(value);
};

const castNumber = (value: unknown) => {
  if (typeof value !== 'string') {
    return value;
  }

  const digits = value.replace(/\s/g, '');

  return digits === '' ? NaN : Number(digits);
};

const castBoolean = (value: unknown) => {
  if (/^(true|1)$/i.test(String(value))) {
    return true;
  }

  return /^(false|0)$/i.test(String(value)) ? false : value;
};

const castObject = (value: unknown) => {
  const parsed = parseJSON(value);

  return isObject(parsed) ? parsed : null;
};

const castArray = (value: unknown) => {
  if (value === undefined) {
    return value;
  }

  const parsed = parseJSON(value);

  return Array.isArray(parsed) ? parsed : null;
};

/* -------------------------------------------------------------------------------------------------
 * Rules
 * -----------------------------------------------------------------------------------------------*/

interface Rule<TValue> {
  test: (value: TValue) => boolean;
  message: Message;
}

/** Only the first broken rule is reported, as a field shows one error. */
const withRules = <TValue>(schema: z.ZodType<TValue>, rules: Rule<TValue>[]) => {
  if (rules.length === 0) {
    return schema;
  }

  return schema.refine((value) => rules.every(({ test }) => test(value)), {
    error: (issue) => {
      const message = rules.find(({ test }) => !test(issue.input as TValue))?.message;

      return typeof message === 'function' ? message(issue) : message;
    },
  });
};

const toInteger = (val?: string | number): number | undefined => {
  if (typeof val === 'number' || val === undefined) {
    return val;
  } else {
    const num = Number(val);
    return isNaN(num) ? undefined : num;
  }
};

const isRequired = (attribute: Attribute, { status }: ValidationOptions) =>
  status !== 'draft' && !!attribute.required && attribute.type !== 'password';

/**
 * The limits of a string, an array or a number. A draft can be too short or too low, but never too
 * long or too high.
 */
const getLimitRules = <TValue extends string | number | unknown[]>(
  attribute: Attribute,
  { status }: ValidationOptions
): Rule<TValue>[] => {
  const measure = (value: TValue) => (typeof value === 'number' ? value : value.length);
  const rules: Rule<TValue>[] = [];

  const getLimit = (key: 'min' | 'max') => {
    const value = key in attribute ? toInteger((attribute as any)[key]) : undefined;

    if (value !== undefined) {
      return { value, message: translatedErrors[key] };
    }

    const length = (attribute as any)[`${key}Length`];

    return length && Number.isInteger(length)
      ? { value: length as number, message: translatedErrors[`${key}Length`] }
      : undefined;
  };

  const min = status === 'draft' ? undefined : getLimit('min');
  const max = getLimit('max');

  if (min) {
    rules.push({
      test: (value) => measure(value) >= min.value,
      message: intlError({ ...min.message, values: { min: min.value } }),
    });
  }

  if (max) {
    rules.push({
      test: (value) => measure(value) <= max.value,
      message: intlError({ ...max.message, values: { max: max.value } }),
    });
  }

  return rules;
};

const matches = (regex: RegExp): Rule<string> => ({
  test: (value) => value.search(regex) !== -1,
  message: withPath(`must match the following: "${regex}"`),
});

/** The rules that the type of a text attribute brings. */
const getTextRules = (attribute: Attribute): Rule<string>[] => {
  switch (attribute.type) {
    case 'biginteger':
      return [matches(/^-?\d*$/)];
    case 'email':
      return [{ test: isEmail, message: intlError(translatedErrors.email) }];
    case 'enumeration': {
      const values: string[] = attribute.enum;

      return [
        {
          test: (value) => values.includes(value),
          message: withPath(`must be one of the following values: ${values.join(', ')}`),
        },
      ];
    }
    case 'uid':
      return [matches(attribute.regex ? new RegExp(attribute.regex) : /^[A-Za-z0-9-_.~]*$/)];
    default:
      return [];
  }
};

const isJSON = (value: unknown) => {
  // An empty field is not checked. A value that came from the API is still an object.
  if (!value) {
    return true;
  }

  try {
    if (typeof value === 'object') {
      JSON.stringify(value);
    } else {
      JSON.parse(value as string);
    }

    return true;
  } catch {
    return false;
  }
};

/* -------------------------------------------------------------------------------------------------
 * createValidationSchema
 * -----------------------------------------------------------------------------------------------*/

/** Any value. With `z.any()`, an object that lacks the key is rejected before the rules run. */
const ANY = z.transform((value: unknown) => value);

/** Picks the schema from the value, and reports the issues of that schema only. */
const dynamic = (getSchema: (value: any) => z.ZodType): z.ZodType =>
  ANY.check((payload) => {
    const result = getSchema(payload.value)._zod.run(
      { value: payload.value, issues: [] },
      { async: false }
    ) as z.core.ParsePayload;

    payload.value = result.value;
    payload.issues.push(...result.issues);
  });

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The removed attributes that are inside of `name`, with a path that starts from there. */
const getNestedRemoved = (removed: string[], name: string): string[] => {
  if (removed.length === 0) {
    return removed;
  }

  const prefix = `${name}.`;
  // Match both numeric indices [0] and __temp_key__ values [some_key]
  const bracketRegex = new RegExp(`^${escapeRegex(name)}\\[[^\\]]+\\]\\.`);

  return removed
    .filter((path) => path.startsWith(prefix) || bracketRegex.test(path))
    .map((path) =>
      path.startsWith(prefix) ? path.slice(prefix.length) : path.replace(bracketRegex, '')
    );
};

/**
 * Builds the schema that checks the values of an entry. Error messages that are translations go
 * through `intlError`: read them with `getValidationErrors`.
 */
const createValidationSchema = (
  attributes: Attributes = {},
  components: ComponentsDictionary = {},
  options: ValidationOptions = { status: null }
): z.ZodType<Record<string, any>> => {
  const withCast = (cast: (value: unknown) => unknown, schema: z.ZodType): z.ZodType =>
    options.strict ? schema : z.preprocess(cast, schema);

  // Large models use the same component in many places, so each one is built once, on first use
  const componentSchemas = new Map<string, z.ZodType>();

  const getComponentSchema = (uid: string, removed: string[]): z.ZodType => {
    const key = JSON.stringify([uid, removed]);
    let schema = componentSchemas.get(key);

    if (!schema) {
      schema = createModelSchema(components[uid].attributes, removed);
      componentSchemas.set(key, schema);
    }

    return schema;
  };

  const createArraySchema = (attribute: Attribute, item: z.ZodType) => {
    const required = isRequired(attribute, options);
    const array = withRules<unknown[]>(
      z.array(item, { error: typeError('array', required ? REQUIRED : undefined) }),
      [
        ...getLimitRules<unknown[]>(attribute, options),
        ...(required ? [{ test: (value: unknown[]) => value.length > 0, message: REQUIRED }] : []),
      ]
    );

    return withCast(castArray, required ? array : array.nullish());
  };

  const createTextSchema = (attribute: Attribute) => {
    const required = isRequired(attribute, options);
    const rules = getTextRules(attribute);

    if (required) {
      rules.push({ test: (value) => value !== '', message: REQUIRED });
    }

    rules.push(...getLimitRules<string>(attribute, options));

    if ('regex' in attribute && attribute.regex) {
      const regex = new RegExp(attribute.regex);

      rules.push({
        test: (value) => (value === '' && !attribute.required) || value.search(regex) !== -1,
        message: intlError({
          id: translatedErrors.regex.id,
          defaultMessage: 'The value does not match the defined pattern.',
        }),
      });
    }

    const text = withRules(
      z.string({ error: typeError('string', required ? REQUIRED : undefined) }),
      rules
    );

    return withCast(castString, required ? text : text.nullish());
  };

  /** A value of any type, `null` included. */
  const createAnySchema = (attribute: Attribute, rules: Rule<unknown>[] = []) =>
    withRules<unknown>(ANY, [
      ...rules,
      ...(isRequired(attribute, options)
        ? [{ test: (value: unknown) => !isMissing(value), message: REQUIRED }]
        : []),
    ]);

  const relationItems = z.array(
    withCast(
      castObject,
      z.looseObject(
        { id: withCast(castNumber, z.number({ error: typeError('number') })) },
        { error: typeError('object') }
      )
    )
  );

  const relationSchema = dynamic((value) => {
    if (Array.isArray(value)) {
      return relationItems;
    }

    // Some API responses hold the number of related entries, as { count: x }
    return !value || typeof value === 'object' ? z.any() : invalidRelation;
  });

  const createAttributeSchema = (attribute: Attribute, removed: string[]): z.ZodType => {
    const required = isRequired(attribute, options);

    switch (attribute.type) {
      case 'component': {
        const component = z.lazy(() => getComponentSchema(attribute.component, removed));

        if (attribute.repeatable) {
          return createArraySchema(attribute, withCast(castObject, component));
        }

        return withCast(
          castObject,
          required
            ? withRules<unknown>(ANY, [
                { test: (value) => !isMissing(value), message: REQUIRED },
              ]).pipe(component)
            : // Without a value, the cast gives null
              options.strict
              ? component.nullish()
              : component.nullable()
        );
      }
      case 'dynamiczone':
        return createArraySchema(
          attribute,
          dynamic((value) => {
            const uid = value?.__component;

            return typeof uid === 'string' && uid in components
              ? withCast(castObject, getComponentSchema(uid, removed))
              : unknownComponent;
          })
        );
      case 'media':
        return createAnySchema(
          attribute,
          // An untouched multiple field is loaded as [], which would still publish
          attribute.multiple && required
            ? [
                {
                  test: (value) => !Array.isArray(value) || value.length > 0,
                  message: REQUIRED,
                },
              ]
            : []
        );
      case 'relation':
        return relationSchema;
      case 'boolean': {
        const boolean = z.boolean({ error: typeError('boolean', required ? REQUIRED : undefined) });

        return withCast(castBoolean, required ? boolean : boolean.nullish());
      }
      case 'decimal':
      case 'float':
      case 'integer': {
        const number = withRules(
          z.number({ error: typeError('number', required ? REQUIRED : undefined) }),
          getLimitRules<number>(attribute, options)
        );

        return withCast(castNumber, required ? number : number.nullish());
      }
      case 'blocks':
        return createAnySchema(attribute, [
          {
            test: (value) => !value || Array.isArray(value),
            message: intlError(translatedErrors.json),
          },
        ]);
      case 'json':
        return createAnySchema(attribute, [
          { test: isJSON, message: intlError(translatedErrors.json) },
        ]);
      case 'biginteger':
      case 'email':
      case 'enumeration':
      case 'password':
      case 'richtext':
      case 'string':
      case 'text':
      case 'uid':
        return createTextSchema(attribute);
      default:
        return createAnySchema(attribute);
    }
  };

  const unknownComponent = z.looseObject(
    {
      __component: z.string({ error: typeError('string') }).refine(() => false, {
        error: withPath(
          `must be one of the following values: ${Object.keys(components).join(', ')}`
        ),
      }),
    },
    { error: typeError('object') }
  );

  const createModelSchema = (
    attributes: Attributes,
    removed: string[] = []
  ): z.ZodType<Record<string, any>> => {
    const shape: Record<string, z.ZodType> = {};

    for (const [name, attribute] of Object.entries(attributes)) {
      // An attribute that is not visible is not validated
      if (!DOCUMENT_META_FIELDS.includes(name) && !removed.includes(name)) {
        shape[name] = createAttributeSchema(attribute, getNestedRemoved(removed, name));
      }
    }

    return z.looseObject(shape, { error: typeError('object') });
  };

  return createModelSchema(attributes, options.removedAttributes);
};

const invalidRelation = z.any().refine(() => false, {
  error: 'Relation values must be either null, an array of objects with {id} or an object.',
});

export { createValidationSchema };
export type { ValidationOptions };
