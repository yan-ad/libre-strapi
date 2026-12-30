import { getValidationErrors, translatedErrors } from '@strapi/admin/strapi-admin';

import { createValidationSchema, type ValidationOptions } from '../validation';

const components: any = {
  'basic.seo': {
    attributes: {
      id: { type: 'integer' },
      title: { type: 'string', required: true },
      link: { type: 'component', component: 'basic.link' },
    },
  },
  'basic.link': { attributes: { url: { type: 'string', required: true } } },
};

const run = (attributes: any, values: unknown, options: Partial<ValidationOptions> = {}) => {
  const { data, error } = createValidationSchema(attributes, components, {
    status: 'published',
    ...options,
  }).safeParse(values);

  return error ? { errors: getValidationErrors(error) } : { data };
};

const withValues = (message: object, values: object) => ({ ...message, values });

describe('createValidationSchema', () => {
  it.each([
    'string',
    'uid',
    'email',
    'enumeration',
    'biginteger',
    'integer',
    'boolean',
    'json',
    'blocks',
    'date',
    'media',
    'relation',
    'component',
    'dynamiczone',
  ])('accepts a missing or null %s, unless it is required on publish', (type) => {
    const attribute = { type, enum: ['a'], component: 'basic.seo' };
    const required = { field: { ...attribute, required: true } };

    for (const values of [{}, { field: null }]) {
      expect(run({ field: attribute }, values).errors).toBeUndefined();
      expect(run({ field: attribute }, values, { strict: true }).errors).toBeUndefined();
      expect(run(required, values, { status: 'draft' }).errors).toBeUndefined();

      // The server checks the relations
      const errors = type === 'relation' ? undefined : { field: translatedErrors.required };
      expect(run(required, values).errors).toEqual(errors);
      expect(run(required, values, { strict: true }).errors).toEqual(errors);
    }
  });

  it('casts values, unless it is strict', () => {
    const attributes = {
      price: { type: 'integer' },
      big: { type: 'biginteger' },
      active: { type: 'boolean' },
      seo: { type: 'component', component: 'basic.seo' },
    };
    const values = { price: '12', big: 34, active: 'true', other: 1 };

    expect(run(attributes, values).data).toEqual({
      price: 12,
      big: '34',
      active: true,
      seo: null,
      other: 1,
    });
    expect(Object.keys(run(attributes, values, { strict: true }).errors!)).toEqual([
      'price',
      'big',
      'active',
    ]);
  });

  it('checks the minimum on publish only, and the maximum always', () => {
    const attributes = {
      name: { type: 'string', minLength: 3 },
      code: { type: 'string', maxLength: 2 },
      low: { type: 'integer', min: 5 },
      high: { type: 'decimal', max: 5 },
      list: { type: 'component', component: 'basic.link', repeatable: true, min: 1 },
    };
    const values = { name: 'ab', code: 'abc', low: 1, high: 5.5, list: [] };
    const always = {
      code: withValues(translatedErrors.maxLength, { max: 2 }),
      high: withValues(translatedErrors.max, { max: 5 }),
    };

    expect(run(attributes, values).errors).toEqual({
      ...always,
      name: withValues(translatedErrors.minLength, { min: 3 }),
      low: withValues(translatedErrors.min, { min: 5 }),
      list: withValues(translatedErrors.min, { min: 1 }),
    });
    expect(run(attributes, values, { status: 'draft' }).errors).toEqual(always);
  });

  it('lets an empty string skip the regex of an optional field', () => {
    const name = { type: 'string', regex: '^[a-z]+$' };

    expect(run({ name }, { name: '' }).errors).toBeUndefined();
    expect(run({ name }, { name: 'A' }).errors).toEqual({
      name: {
        id: translatedErrors.regex.id,
        defaultMessage: 'The value does not match the defined pattern.',
      },
    });
  });

  it('checks the items of a dynamic zone with the schema of their component', () => {
    const zone = { type: 'dynamiczone' };

    expect(
      run(
        { zone },
        { zone: [{ __component: 'basic.seo', title: 'a' }, { __component: 'basic.link' }] }
      ).errors
    ).toEqual({ zone: [undefined, { url: translatedErrors.required }] });
    expect(run({ zone }, { zone: [{ __component: 'nope' }] }).errors).toEqual({
      zone: [
        {
          __component:
            'zone[0].__component must be one of the following values: basic.seo, basic.link',
        },
      ],
    });
  });

  it('checks the ids of relations', () => {
    const tags = { type: 'relation' };

    expect(run({ tags }, { tags: [{ id: '1', name: 'a' }] }).data).toEqual({
      tags: [{ id: 1, name: 'a' }],
    });
    expect(run({ tags }, { tags: { count: 2 } }).errors).toBeUndefined();
    expect(run({ tags }, { tags: [{}] }).errors).toEqual({
      tags: [{ id: 'tags[0].id is a required field' }],
    });
    expect(run({ tags }, { tags: 'a' }).errors).toEqual({
      tags: expect.stringContaining('Relation values must be'),
    });
  });

  it('skips removed attributes, at any depth', () => {
    const attributes = {
      name: { type: 'string', required: true },
      seo: { type: 'component', component: 'basic.seo' },
      list: { type: 'component', component: 'basic.seo', repeatable: true },
    };
    const values = { seo: { link: {} }, list: [{ link: {} }] };

    expect(
      run(attributes, values, {
        removedAttributes: ['name', 'seo.link.url', 'list[0].title'],
      }).errors
    ).toEqual({
      seo: { title: translatedErrors.required },
      list: [{ link: { url: translatedErrors.required } }],
    });
  });
});
