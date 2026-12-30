import { validateValues } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

import { getInnerErrors } from '../../../../utils/getInnerErrors';
import { attributeTypes } from '../types';

const getErrorIds = async (schema: z.ZodType, values: Record<string, unknown>) => {
  try {
    await validateValues(schema, values);

    return {};
  } catch (err) {
    return Object.fromEntries(
      Object.entries(getInnerErrors(err as z.ZodError)).map(([name, { id }]) => [name, id])
    );
  }
};

const validateEnum = async (enumValues: string[]) => {
  const errors = await getErrorIds(attributeTypes.enumeration([], []), {
    name: 'category',
    type: 'enumeration',
    enum: enumValues,
  });

  return errors.enum;
};

describe('attributeTypes.enumeration', () => {
  it('accepts a non-empty list of values', async () => {
    await expect(validateEnum(['one', 'two'])).resolves.toBeUndefined();
  });

  it('accepts GraphQL reserved words as values', async () => {
    await expect(validateEnum(['true', 'false', 'null'])).resolves.toBeUndefined();
  });

  it('reports a reserved word that collides with its GraphQL name', async () => {
    await expect(validateEnum(['true', 'TRUE'])).resolves.toBe(
      'content-type-builder.error.validation.enum-duplicate'
    );
  });

  /**
   * The generic `components.Input.error.validation.min` message interpolates `{min}`, but CTB
   * renders field errors as `formatMessage({ id: error })` without any values, so it used to leak
   * the raw `(min: {min})` placeholder. See strapi/strapi#19030.
   */
  it('reports an empty enumeration with a message that needs no interpolation', async () => {
    const message = await validateEnum([]);

    expect(message).toBe('content-type-builder.error.validation.enum-empty');
    expect(message).not.toContain('{min}');
  });
});

describe('attributeTypes', () => {
  const REQUIRED = 'components.Input.error.validation.required';
  const MIN_SUP_MAX = 'content-type-builder.error.validation.minSupMax';

  it('reports the missing name and type of an empty form', async () => {
    await expect(getErrorIds(attributeTypes.string([], []), {})).resolves.toEqual({
      name: REQUIRED,
      type: REQUIRED,
    });
  });

  it('rejects taken, reserved and malformed names', async () => {
    const schema = attributeTypes.string(['fooBar'], ['id']);
    const getNameError = async (name: unknown) =>
      (await getErrorIds(schema, { name, type: 'string' })).name;

    await expect(getNameError('foo_bar')).resolves.toBe('components.Input.error.validation.unique');
    await expect(getNameError('ID')).resolves.toBe(
      'content-type-builder.error.attributeName.reserved-name'
    );
    await expect(getNameError('1a')).resolves.toBe('components.Input.error.validation.regex');
    await expect(getNameError('')).resolves.toBe(REQUIRED);
    await expect(getNameError('title')).resolves.toBeUndefined();
  });

  it.each([
    ['strings from number inputs', { minLength: '1', maxLength: '10' }, {}],
    ['null for emptied inputs', { minLength: null, maxLength: null, default: null }, {}],
    ['a number as a default', { default: 5 }, {}],
    ['a min above the max', { minLength: '10', maxLength: '9' }, { minLength: MIN_SUP_MAX }],
    [
      'a max that is not positive',
      { maxLength: 0 },
      { maxLength: 'content-type-builder.error.validation.positive' },
    ],
    ['a decimal length', { maxLength: '1.5' }, { maxLength: 'maxLength must be an integer' }],
    ['a wrong regex', { regex: '[' }, { regex: 'content-type-builder.error.validation.regex' }],
  ])('checks a string field with %s', async (_, values, errors) => {
    await expect(
      getErrorIds(attributeTypes.string([], []), { name: 'title', type: 'string', ...values })
    ).resolves.toEqual(errors);
  });

  it.each([
    ['integer', { min: '2', max: '10' }, {}],
    ['integer', { min: 11, max: 10 }, { min: MIN_SUP_MAX }],
    ['integer', { min: 0, max: -3 }, { min: MIN_SUP_MAX }],
    ['decimal', { min: '1.5', max: '1.4' }, { min: MIN_SUP_MAX }],
    ['biginteger', { min: '9', max: '10' }, {}],
    ['biginteger', { min: '10', max: '9' }, { min: MIN_SUP_MAX }],
  ] as const)('compares the min and the max of a field: %s %p', async (type, values, errors) => {
    await expect(
      getErrorIds(attributeTypes[type]([], []), { name: 'price', type, ...values })
    ).resolves.toEqual(errors);
  });

  it('checks the target attribute of a two-way relation only', async () => {
    const validate = (targetAttribute: string | null) =>
      getErrorIds(
        attributeTypes.relation([], [], [{ name: 'taken' }], {
          initialData: {},
          modifiedData: {
            name: 'author',
            relation: 'oneToOne',
            targetAttribute: targetAttribute ?? undefined,
          },
        }),
        { name: 'author', type: 'relation', relation: 'oneToOne', target: 'a', targetAttribute }
      );

    await expect(validate(null)).resolves.toEqual({});
    await expect(validate('article')).resolves.toEqual({});
    await expect(validate('taken')).resolves.toEqual({
      targetAttribute: 'content-type-builder.error.validation.relation.targetAttribute-taken',
    });
  });
});
