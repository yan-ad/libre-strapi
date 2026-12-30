import { describe, test, expect, beforeEach, afterEach } from 'vitest';

/**
 * Coverage for the `permission` schema's `action-validity` test.
 *
 * The lint-cleanup branch rewrote the check from `!!getActionFromProvider(actionId)` to an
 * explicit `action !== undefined && action !== null`. `actionProvider.get()` returns an action
 * object or `undefined`, so the two forms are equivalent for every value the provider can
 * actually produce — this suite locks that contract (object => valid, undefined => invalid,
 * nil action => deferred to `.required()`), which previously had NO unit coverage at all.
 *
 * The validator reads the global `strapi` (via `getService('permission')` =
 * `strapi.service('admin::permission')`). The shared unit setup (unit-test-utils/jest-setup.js)
 * rebuilds `strapi.service` to resolve `admin::x` from `strapi.admin.services[x]`, so we stub
 * the provider by assigning a `strapi` instance with that shape.
 */
import { validateSchema } from '@strapi/utils';

import { permission, updatePermissions } from '../common-validators';

type ProviderResult =
  { actionId: string; subjects?: unknown; options?: unknown } | undefined | null;

const stubActionProvider = (get: (actionId: string) => ProviderResult) => {
  (global as any).strapi = {
    plugins: {},
    api: {},
    admin: {
      services: {
        permission: { actionProvider: { get } },
      },
    },
  };
};

const errorsOf = async (value: unknown): Promise<string[]> => {
  try {
    await validateSchema(permission)(value);
    return [];
  } catch (e: any) {
    return (e?.details?.errors ?? []).map((error: { message: string }) => error.message);
  }
};

describe('permission validation — action-validity', () => {
  let previousStrapi: unknown;

  beforeEach(() => {
    previousStrapi = (global as any).strapi;
  });

  afterEach(() => {
    // global.strapi is non-configurable (unit-test-utils/jest-setup.js); delete throws and the setter rejects undefined.
    if (previousStrapi !== undefined) {
      (global as any).strapi = previousStrapi;
    } else {
      (global as any).strapi = {
        plugins: {},
        api: {},
        admin: { services: {} },
      };
    }
  });

  test('accepts a permission whose action exists in the provider', async () => {
    stubActionProvider((actionId) => ({ actionId, subjects: null }));

    const errors = await errorsOf({ action: 'admin::marketplace.read' });

    expect(errors).toEqual([]);
  });

  test('rejects a permission whose action is unknown to the provider (get returns undefined)', async () => {
    stubActionProvider(() => undefined);

    const errors = await errorsOf({ action: 'admin::does.not.exist' });

    expect(errors).toContain('action is not an existing permission action');
  });

  test('rejects when the provider returns null (treated the same as undefined)', async () => {
    stubActionProvider(() => null);

    const errors = await errorsOf({ action: 'admin::marketplace.read' });

    expect(errors).toContain('action is not an existing permission action');
  });

  test('defers a nil action to the required check rather than reporting it as invalid', async () => {
    stubActionProvider(() => undefined);

    const errors = await errorsOf({});

    // `.required()` reports the missing action; `action-validity` short-circuits on nil,
    // so the "not an existing action" error must NOT be raised for an absent action.
    expect(errors).toContain('action is a required field');
    expect(errors).not.toContain('action is not an existing permission action');
  });

  describe('subject and properties', () => {
    beforeEach(() => {
      stubActionProvider((actionId) => ({
        actionId,
        subjects: ['api::a.a'],
        options: { applyToProperties: ['fields'] },
      }));
    });

    test.each([undefined, null, 'api::b.b'])('rejects the subject %s', async (subject) => {
      expect(await errorsOf({ action: 'read', subject })).toEqual(['Invalid subject submitted']);
    });

    test('rejects a missing subject', async () => {
      expect(await errorsOf({ action: 'read' })).toEqual(['Invalid subject submitted']);
    });

    test('checks the subject and the properties when another key is invalid', async () => {
      expect(
        await errorsOf({ action: 'read', subject: 'x', properties: { other: 1 }, conditions: 5 })
      ).toEqual([
        'conditions must be a `array` type, but the final value was: `5`.',
        'Invalid subject submitted',
        'Invalid property set at properties',
      ]);
    });

    test('writes the full path of an invalid property set', async () => {
      const permissions = [{ action: 'read', subject: 'api::a.a', properties: { other: 1 } }];

      await expect(validateSchema(updatePermissions)({ permissions })).rejects.toThrow(
        'Invalid property set at permissions[0].properties'
      );
    });

    test.each([
      [['a', 'a'], 'Fields format are incorrect (duplicates).'],
      [['a', 'a.b'], 'Fields format are incorrect (bad nesting).'],
      ['a', 'this must be a `array` type, but the final value was: `"a"`.'],
    ])('rejects the fields %j', async (fields, message) => {
      const value = { action: 'read', subject: 'api::a.a', properties: { fields } };

      expect(await errorsOf(value)).toEqual([message]);
    });

    test('rejects duplicated permissions', async () => {
      const permissions = [
        { action: 'read', subject: 'api::a.a' },
        { action: 'read', subject: 'api::a.a' },
      ];

      await expect(validateSchema(updatePermissions)({ permissions })).rejects.toThrow(
        'Some permissions are duplicated (same action and subject)'
      );
    });
  });
});
