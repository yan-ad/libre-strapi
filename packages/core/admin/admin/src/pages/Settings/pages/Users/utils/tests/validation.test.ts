import * as z from 'zod/v4';

import { toFormikValidate, validateValues } from '../../../../../../utils/validation';
import { always, checkUserPasswords, COMMON_USER_SCHEMA } from '../validation';

const schema = z.looseObject(COMMON_USER_SCHEMA).superRefine(checkUserPasswords, always);
const getErrors = toFormikValidate(schema);

const user = { firstname: 'Kai', email: 'kai@example.com' };

describe('user form schema', () => {
  it('trims the firstname, lowercases the email and keeps other keys', async () => {
    await expect(
      validateValues(schema, { firstname: ' Kai ', email: 'KAI@example.com', other: 1 })
    ).resolves.toMatchObject({ firstname: 'Kai', email: 'kai@example.com', other: 1 });
  });

  it('sends no username and no password when they are empty', async () => {
    const values = { ...user, username: '', password: '', confirmPassword: '' };
    const result = await validateValues(schema, values);

    expect(result.username).toBeUndefined();
    expect(result.password).toBeUndefined();
  });

  it('requires a firstname and an email', async () => {
    const errors = await getErrors({ firstname: '  ' });

    expect(errors.firstname.id).toBe('components.Input.error.validation.required');
    expect(errors.email.id).toBe('components.Input.error.validation.required');
  });

  it('requires the confirmation of a new password', async () => {
    const errors = await getErrors({ ...user, password: 'Testing123', confirmPassword: '' });

    expect(errors).toEqual({
      confirmPassword: {
        id: 'components.Input.error.validation.required',
        defaultMessage: 'This field is required',
      },
    });
  });

  it.each([
    ['Testing123', 'Testing124'],
    ['', 'Testing123'],
  ])('rejects the password "%s" confirmed by "%s"', async (password, confirmPassword) => {
    const errors = await getErrors({ ...user, password, confirmPassword });

    expect(errors.confirmPassword.id).toBe('components.Input.error.password.noMatch');
  });

  it('compares the passwords when another field is invalid', async () => {
    const errors = await getErrors({ password: 'Testing123', confirmPassword: 'other' });

    expect(errors.firstname).toBeDefined();
    expect(errors.confirmPassword.id).toBe('components.Input.error.password.noMatch');
  });

  it.each([
    ['Test1', 'components.Input.error.validation.minLength'],
    ['TESTING123', 'components.Input.error.contain.lowercase'],
    ['testing123', 'components.Input.error.contain.uppercase'],
    ['TestingTest', 'components.Input.error.contain.number'],
    [`Aa1${'é'.repeat(35)}`, 'components.Input.error.contain.maxBytes'],
  ])('rejects the password %s', async (password, id) => {
    const errors = await getErrors({ ...user, password, confirmPassword: password });

    expect(errors.password.id).toBe(id);
  });
});
