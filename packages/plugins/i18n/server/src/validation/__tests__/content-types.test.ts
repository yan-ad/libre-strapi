import {
  validateFillFromLocaleInput,
  validateGetNonLocalizedAttributesInput,
} from '../content-types';

describe('content types validation', () => {
  beforeEach(() => {
    global.strapi = {
      contentType: (uid: string) =>
        ({ single: { kind: 'singleType' }, many: { kind: 'collectionType' } })[uid],
    } as any;
  });

  it('requires an id, except for single types', async () => {
    const validate = validateGetNonLocalizedAttributesInput;

    await expect(validate({ model: 'many', id: 1, locale: 'en' })).resolves.toBeTruthy();
    await expect(validate({ model: 'many', locale: 'en' })).rejects.toThrow(
      'id is a required field'
    );
    await expect(validate({ model: 'single', locale: 'en' })).resolves.toBeTruthy();
    await expect(validate({ model: 'single', id: null, locale: 'en' })).resolves.toBeTruthy();
    await expect(validate({})).rejects.toThrow('3 errors occurred');
  });

  it('requires a document id, except for single types', async () => {
    const validate = validateFillFromLocaleInput;
    const locales = { sourceLocale: 'en', targetLocale: 'fr' };

    await expect(
      validate({ ...locales, documentId: 'a', collectionType: 'collection-types' })
    ).resolves.toBeTruthy();
    await expect(validate({ ...locales, collectionType: 'collection-types' })).rejects.toThrow(
      'documentId is a required field'
    );
    await expect(
      validate({ ...locales, documentId: null, collectionType: 'single-types' })
    ).resolves.toBeTruthy();
    await expect(validate({ ...locales, documentId: 'a', collectionType: 'x' })).rejects.toThrow(
      'collectionType must be one of the following values: collection-types, single-types'
    );
  });
});
