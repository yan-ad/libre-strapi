import { describe, test, expect } from 'vitest';

/**
 * These exercise the real validators (not the mocked controller suite) to lock in a subtle
 * contract: the email "lowercase" and firstname "trimmed" rules
 * are assertions, not transforms — non-normalized input is rejected, never rewritten.
 *
 * Controllers that want to accept mixed-case email must lowercase it themselves before validating
 * (see `normalizeEmail`); relying on the schema to normalize would silently reject those requests.
 */
import { validateProfileUpdateInput, validateUserUpdateInput } from '../user';

const messagesOf = async (fn: () => Promise<unknown>): Promise<string[]> => {
  try {
    await fn();
    throw new Error('Expected validation to reject, but it resolved');
  } catch (e: any) {
    const errors = e?.details?.errors ?? [];
    return errors.map((err: { message: string }) => err.message);
  }
};

describe('admin user update validation (strict mode)', () => {
  describe('validateProfileUpdateInput', () => {
    test('rejects an uppercase email rather than lowercasing it', async () => {
      const messages = await messagesOf(() =>
        validateProfileUpdateInput({ email: 'CASE-B@STRAPI.IO' })
      );
      expect(messages).toContain('email must be a lowercase string');
    });

    test('rejects an untrimmed firstname rather than trimming it', async () => {
      const messages = await messagesOf(() =>
        validateProfileUpdateInput({ email: 'a@b.io', firstname: '  spaced  ' })
      );
      expect(messages).toContain('firstname must be a trimmed string');
    });

    test('returns already-normalized input unchanged', async () => {
      const input = { email: 'a@b.io', firstname: 'Kai' };
      const result = await validateProfileUpdateInput(input);
      expect(result).toEqual(input);
    });
  });

  describe('validateUserUpdateInput', () => {
    test('rejects an uppercase email rather than lowercasing it', async () => {
      const messages = await messagesOf(() =>
        validateUserUpdateInput({ email: 'CASE-B@STRAPI.IO', roles: [1] })
      );
      expect(messages).toContain('email must be a lowercase string');
    });
  });

  describe('current password', () => {
    const password = 'Testing123';

    test.each([{ password }, { password, currentPassword: '' }])(
      'is required with a new password: %j',
      async (input) => {
        expect(await messagesOf(() => validateProfileUpdateInput(input))).toEqual([
          'currentPassword is a required field',
        ]);
      }
    );

    test('is required even when another field is invalid', async () => {
      expect(await messagesOf(() => validateProfileUpdateInput({ password, email: 5 }))).toEqual([
        'email must be a `string` type, but the final value was: `5`.',
        'currentPassword is a required field',
      ]);
    });

    test('is optional without a new password', async () => {
      await expect(validateProfileUpdateInput({})).resolves.toEqual({});
    });
  });

  test('reports every password rule that fails', async () => {
    expect(await messagesOf(() => validateUserUpdateInput({ password: '' }))).toEqual([
      'password must be at least 8 characters',
      'password must contain at least one lowercase character',
      'password must contain at least one uppercase character',
      'password must contain at least one number',
    ]);
  });

  test('rejects a password of more than 72 bytes', async () => {
    expect(
      await messagesOf(() => validateUserUpdateInput({ password: `Aa1${'é'.repeat(35)}` }))
    ).toEqual(['password must be less than 73 bytes']);
  });

  test('rejects unknown keys', async () => {
    expect(await messagesOf(() => validateUserUpdateInput({ blocked: true, id: 1 }))).toEqual([
      'this field has unspecified keys: blocked, id',
    ]);
  });
});
