import { createValidationSchema } from '../validation';

const gallery = {
  gallery: { type: 'media' as const, multiple: true, required: true },
};

describe('createValidationSchema required multiple media', () => {
  test('rejects an empty array on publish', async () => {
    const schema = createValidationSchema(gallery, {}, { status: 'published' });

    await expect(schema.parseAsync({ gallery: [] })).rejects.toThrow();
  });

  test('rejects null and a missing value on publish', async () => {
    const schema = createValidationSchema(gallery, {}, { status: 'published' });

    await expect(schema.parseAsync({ gallery: null })).rejects.toThrow();
    await expect(schema.parseAsync({})).rejects.toThrow();
  });

  test('accepts a selected file on publish', async () => {
    const schema = createValidationSchema(gallery, {}, { status: 'published' });

    await expect(schema.parseAsync({ gallery: [{ id: 1 }] })).resolves.toEqual({
      gallery: [{ id: 1 }],
    });
  });

  test('accepts an empty array on a draft', async () => {
    const schema = createValidationSchema(gallery, {}, { status: 'draft' });

    await expect(schema.parseAsync({ gallery: [] })).resolves.toEqual({ gallery: [] });
  });

  test('accepts an empty array when the field is not required', async () => {
    const schema = createValidationSchema(
      { gallery: { type: 'media', multiple: true, required: false } },
      {},
      { status: 'published' }
    );

    await expect(schema.parseAsync({ gallery: [] })).resolves.toEqual({ gallery: [] });
  });

  test('still accepts a file on required single media', async () => {
    const schema = createValidationSchema(
      { cover: { type: 'media', multiple: false, required: true } },
      {},
      { status: 'published' }
    );

    await expect(schema.parseAsync({ cover: { id: 1 } })).resolves.toEqual({ cover: { id: 1 } });
    await expect(schema.parseAsync({ cover: null })).rejects.toThrow();
  });
});
