import { intlError } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

import { getInnerErrors } from '../getInnerErrors';

const MAX_ERROR = 'components.Input.error.validation.max';
const JSON_ERROR = 'components.Input.error.validation.json';

const getErrors = (schema: z.ZodType, value: unknown) =>
  getInnerErrors(schema.safeParse(value).error!);

const number = z.number().max(5, { error: MAX_ERROR });
const maxError = { id: MAX_ERROR, defaultMessage: MAX_ERROR, values: { max: 5 } };

describe('getInnerErrors', () => {
  test('can extract relevant parameters from an error', () => {
    expect(getErrors(z.looseObject({ number }), { number: 6 })).toEqual({ number: maxError });
  });

  test('can extract error messages from multiple errors', () => {
    const json = z.string().refine(() => false, { error: JSON_ERROR });

    expect(getErrors(z.looseObject({ json, number }), { json: 'invalid json', number: 6 })).toEqual(
      {
        json: { id: JSON_ERROR, defaultMessage: JSON_ERROR, values: {} },
        number: maxError,
      }
    );
  });

  test('can extract errors from dynamic zones errors', () => {
    const schema = z.looseObject({ dynamicZone: z.array(z.looseObject({ number })) });

    expect(getErrors(schema, { dynamicZone: [{ __component: 'component', number: 6 }] })).toEqual({
      'dynamicZone.0.number': maxError,
    });
  });

  test('reads translation messages', () => {
    const message = { id: 'plugin.error', defaultMessage: 'Wrong', values: { a: 1 } };
    const schema = z.looseObject({ a: z.string({ error: intlError(message) }) });

    expect(getErrors(schema, { a: 1 })).toEqual({ a: message });
  });

  test('keeps the last error of a field', () => {
    const schema = z.looseObject({
      a: z
        .string()
        .refine(() => false, { error: 'first' })
        .refine(() => false, { error: 'last' }),
    });

    expect(getErrors(schema, { a: '' })).toMatchObject({ a: { id: 'last' } });
  });
});
