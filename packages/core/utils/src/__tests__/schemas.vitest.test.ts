import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod/v4';

import * as schemas from '../schemas';
import { ValidationError } from '../errors';
import { getErrorMessages, validateSchema, validateSchemaSync } from '../validators';

const getError = (schema: z.ZodType, data: unknown) => {
  try {
    validateSchemaSync(schema)(data);
  } catch (error) {
    return error as Error & { details: { errors: unknown[] } };
  }

  return undefined;
};

const getMessage = (schema: z.ZodType, value: unknown) =>
  getError(z.looseObject({ key: schema }), { key: value })?.message;

describe('validateSchema', () => {
  it('returns the parsed value', async () => {
    const schema = z.looseObject({ a: z.string().optional() });

    expect(validateSchemaSync(schema)({ b: 1 })).toEqual({ b: 1 });
    await expect(validateSchema(schema)({ a: 'x' })).resolves.toEqual({ a: 'x' });
  });

  it('throws a ValidationError with every issue', async () => {
    const schema = z.looseObject({
      list: z.array(z.looseObject({ a: z.string() })),
      b: z.number(),
    });

    await expect(validateSchema(schema)({ list: [{}], b: 'x' })).rejects.toMatchObject({
      name: 'ValidationError',
      message: '2 errors occurred',
      details: {
        errors: [
          {
            path: ['list', '0', 'a'],
            message: 'list[0].a is a required field',
            name: 'ValidationError',
            value: undefined,
          },
          {
            path: ['b'],
            message: 'b must be a `number` type, but the final value was: `"x"`.',
            name: 'ValidationError',
            value: 'x',
          },
        ],
      },
    });
  });

  it('uses the message of a single issue, or the one it is given', () => {
    const validate = validateSchemaSync(z.looseObject({ a: z.string() }));

    expect(() => validate({})).toThrow('a is a required field');
    expect(() => validate({}, 'Custom')).toThrow('Custom');
  });

  it('keeps the messages that a schema sets', () => {
    expect(getMessage(z.string({ error: 'Not a string' }), 1)).toBe('Not a string');
  });

  it('calls the root value "this"', () => {
    expect(getError(z.looseObject({}), 1)?.message).toBe(
      'this must be a `object` type, but the final value was: `1`.'
    );
  });

  it.each([
    ['null', z.string(), null, 'key must be a `string` type, but the final value was: `null`.'],
    ['string min', z.string().min(3), 'a', 'key must be at least 3 characters'],
    ['string max', z.string().max(1), 'aa', 'key must be at most 1 characters'],
    ['string length', z.string().length(1), 'aa', 'key must be exactly 1 characters'],
    ['regex', z.string().regex(/b/), 'a', 'key must match the following: "/b/"'],
    ['number min', z.number().min(3), 1, 'key must be greater than or equal to 3'],
    ['number max', z.number().max(3), 4, 'key must be less than or equal to 3'],
    ['number gt', z.number().gt(3), 3, 'key must be greater than 3'],
    ['number lt', z.number().lt(3), 3, 'key must be less than 3'],
    ['array min', z.array(z.any()).min(1), [], 'key field must have at least 1 items'],
    [
      'array max',
      z.array(z.any()).max(1),
      [1, 2],
      'key field must have less than or equal to 1 items',
    ],
    ['enum', z.enum(['a', 'b']), 'c', 'key must be one of the following values: a, b'],
    ['unknown keys', z.strictObject({}), { a: 1, b: 1 }, 'key field has unspecified keys: a, b'],
  ])('describes an invalid value: %s', (_, schema, value, message) => {
    expect(getMessage(schema, value)).toBe(message);
  });

  it('does not check the length of a value that has the wrong type', () => {
    expect(getMessage(z.array(z.any()).min(2), 'x')).toBe(
      'key must be a `array` type, but the final value was: `"x"`.'
    );
  });
});

describe('getErrorMessages', () => {
  it('lists the message of each issue', () => {
    const error = getError(z.looseObject({ a: z.string(), b: z.string() }), {});

    expect(getErrorMessages(error as unknown as ValidationError)).toEqual([
      'a is a required field',
      'b is a required field',
    ]);
  });

  it('falls back to the message of the error', () => {
    expect(getErrorMessages(new ValidationError('Nope'))).toEqual(['Nope']);
  });
});

describe('schemas', () => {
  it('requiredString rejects an empty string', () => {
    expect(getMessage(schemas.requiredString(), 'a')).toBeUndefined();
    expect(getMessage(schemas.requiredString(), '')).toBe('key is a required field');
    expect(getMessage(schemas.requiredString(), undefined)).toBe('key is a required field');
  });

  it('strapiID accepts strings and integers from 0', () => {
    expect(getMessage(schemas.strapiID(), 0)).toBeUndefined();
    expect(getMessage(schemas.strapiID(), 'abc')).toBeUndefined();
    expect(getMessage(schemas.strapiID(), undefined)).toBe('key is a required field');

    for (const value of [-1, 1.5, null, {}]) {
      expect(getMessage(schemas.strapiID(), value)).toMatch('key must be a `strapiID` type');
    }
  });

  it('anyObject returns the same object', () => {
    class Config {
      value = 1;
    }
    const config = new Config();

    expect(validateSchemaSync(schemas.anyObject())(config)).toBe(config);
    expect(getMessage(schemas.anyObject(), [])).toMatch('key must be a `object` type');
    expect(getMessage(schemas.anyObject(), null)).toMatch('key must be a `object` type');
  });

  it('anyFunction accepts functions only', () => {
    expect(getMessage(schemas.anyFunction(), () => {})).toBeUndefined();
    expect(getMessage(schemas.anyFunction(), 'a')).toBe('key is not a function');
  });

  it('email accepts an empty string', () => {
    expect(getMessage(schemas.email(), '')).toBeUndefined();
    expect(getMessage(schemas.email(), 'a@b.co')).toBeUndefined();
    expect(getMessage(schemas.email(), 'a')).toBe('key must be a valid email');
  });

  it('dynamic picks the schema from the value and reports its issues', async () => {
    const check = vi.fn(async () => false);
    const schema = z.looseObject({
      key: schemas.dynamic((value) =>
        typeof value === 'string'
          ? z.string().refine(check, { error: 'taken' })
          : z.looseObject({ name: schemas.requiredString() })
      ),
    });

    await expect(validateSchema(schema)({ key: 'a' })).rejects.toThrow('taken');
    await expect(validateSchema(schema)({ key: {} })).rejects.toThrow(
      'key.name is a required field'
    );
    await expect(validateSchema(schema)({})).rejects.toThrow('key is a required field');
  });

  it('dynamic runs its builder for a missing key', () => {
    const schema = z.looseObject({
      key: schemas.dynamic((value) => (value === undefined ? z.any() : z.string())),
    });

    expect(validateSchemaSync(schema)({})).toEqual({});
    expect(() => validateSchemaSync(schema)({ key: 1 })).toThrow('key must be a `string` type');
  });

  it('uniqueProperty reports each item that shares its value', () => {
    const schema = z
      .array(z.looseObject({ name: z.string() }))
      .check(schemas.uniqueProperty('name', 'taken'));

    expect(getMessage(schema, [{ name: 'a' }, { name: 'b' }])).toBeUndefined();
    expect(
      getError(z.looseObject({ key: schema }), {
        key: [{ name: 'a' }, { name: 'b' }, { name: 'a' }],
      })?.details.errors
    ).toMatchObject([{ path: ['key', '0', 'name'] }, { path: ['key', '2', 'name'] }]);
  });
});
