import * as z from 'zod/v4';

import { translatedErrors } from '../translatedErrors';
import { getValidationErrors, intlError, validateValues } from '../validation';

const getErrors = async (schema: z.ZodType, values: unknown) => {
  try {
    await validateValues(schema, values);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return getValidationErrors(error);
    }

    throw error;
  }

  return undefined;
};

describe('validation', () => {
  it('returns the parsed values', async () => {
    const schema = z.looseObject({ name: z.string().trim() });

    await expect(validateValues(schema, { name: ' a ', extra: 1 })).resolves.toEqual({
      name: 'a',
      extra: 1,
    });
  });

  it('gives back translation messages, with their values', async () => {
    const message = { ...translatedErrors.min, values: { min: 2 } };
    const schema = z.looseObject({ count: z.number().min(2, { error: intlError(message) }) });

    await expect(getErrors(schema, { count: 1 })).resolves.toEqual({ count: message });
  });

  it('keeps plain messages', async () => {
    const schema = z.string().min(3, { error: 'Too short' });

    await expect(getErrors(z.looseObject({ name: schema }), { name: 'a' })).resolves.toEqual({
      name: 'Too short',
    });
  });

  it.each([undefined, null])('says that a value is required when it is %s', async (name) => {
    await expect(getErrors(z.looseObject({ name: z.string() }), { name })).resolves.toEqual({
      name: translatedErrors.required,
    });
  });

  it('nests the errors like the values, and keeps the first one of each field', async () => {
    const schema = z.looseObject({
      items: z.array(
        z.looseObject({
          name: z.string().min(3, { error: 'first' }).regex(/b/, { error: 'second' }),
        })
      ),
    });

    const errors = await getErrors(schema, { items: [{ name: 'bbb' }, { name: 'a' }] });

    expect(errors?.items[0]).toBeUndefined();
    expect(errors?.items[1]).toEqual({ name: 'first' });
  });
});
