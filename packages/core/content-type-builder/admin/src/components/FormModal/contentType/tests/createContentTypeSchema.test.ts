import { validateValues } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

import { getInnerErrors } from '../../../../utils/getInnerErrors';
import { createContentTypeSchema } from '../createContentTypeSchema';

const schema = createContentTypeSchema({
  usedContentTypeNames: ['api::taken.taken'],
  reservedModels: ['date'],
  singularNames: ['taken'],
  pluralNames: ['takens'],
  collectionNames: ['old_names'],
});

const getErrorIds = async (values: Record<string, unknown>) => {
  try {
    await validateValues(schema, values);

    return {};
  } catch (err) {
    return Object.fromEntries(
      Object.entries(getInnerErrors(err as z.ZodError)).map(([name, { id }]) => [name, id])
    );
  }
};

const REQUIRED = 'components.Input.error.validation.required';
const valid = { displayName: 'Post', singularName: 'post', pluralName: 'posts' };

describe('createContentTypeSchema', () => {
  it('reports the missing names of an empty form', async () => {
    await expect(getErrorIds({})).resolves.toEqual({
      displayName: REQUIRED,
      singularName: REQUIRED,
      pluralName: REQUIRED,
    });
  });

  it.each([
    [{}, {}],
    [{ displayName: 'Taken' }, { displayName: 'components.Input.error.validation.unique' }],
    [
      { singularName: 'takens' },
      { singularName: 'content-type-builder.error.contentType.singularName-equals-pluralName' },
    ],
    [
      { pluralName: 'old-names' },
      { pluralName: 'content-type-builder.error.contentType.pluralName-equals-collectionName' },
    ],
    [
      { singularName: 'date' },
      { singularName: 'content-type-builder.error.contentTypeName.reserved-name' },
    ],
    // The names are compared even when another field is invalid
    [
      { displayName: '', pluralName: 'Post' },
      {
        displayName: REQUIRED,
        singularName: 'content-type-builder.error.contentType.singularName-used',
        pluralName: 'content-type-builder.error.contentType.pluralName-used',
      },
    ],
  ])('checks %p', async (values, errors) => {
    await expect(getErrorIds({ ...valid, ...values })).resolves.toEqual(errors);
  });
});
