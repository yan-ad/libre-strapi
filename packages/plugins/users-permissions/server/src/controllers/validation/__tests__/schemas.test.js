'use strict';

const {
  validateCallbackBody,
  validateChangePasswordBody,
  validateEmailConfirmationBody,
  validateForgotPasswordBody,
  validateRegisterBody,
  validateResetPasswordBody,
} = require('../auth');
const { validateCreateUserBody, validateUpdateUserBody } = require('../user');

const getMessages = async (promise) => {
  try {
    await promise;
  } catch (error) {
    expect(error.name).toBe('ValidationError');

    return error.details.errors.map(({ message }) => message);
  }

  return [];
};

const NOT_STRINGS = [null, 1, true, {}, ['a@b.co']];

describe('auth validation', () => {
  it.each(NOT_STRINGS)('rejects credentials that are not strings: %j', async (value) => {
    const login = { identifier: 'a@b.co', password: 'secret' };
    const register = { email: 'a@b.co', username: 'a', password: 'secret' };

    for (const key of Object.keys(login)) {
      expect(await getMessages(validateCallbackBody({ ...login, [key]: value }))).toHaveLength(1);
    }

    for (const key of Object.keys(register)) {
      expect(await getMessages(validateRegisterBody({ ...register, [key]: value }))).toHaveLength(
        1
      );
    }

    expect(await getMessages(validateForgotPasswordBody({ email: value }))).toHaveLength(1);
    expect(await getMessages(validateEmailConfirmationBody({ confirmation: value }))).toHaveLength(
      1
    );
  });

  it('keeps unknown keys on register and rejects them on forgot password', async () => {
    const body = { email: 'a@b.co', username: 'a', password: 'secret', extra: 1 };

    await expect(validateRegisterBody(body)).resolves.toEqual(body);
    expect(await getMessages(validateForgotPasswordBody({ email: 'a@b.co', extra: 1 }))).toEqual([
      'this field has unspecified keys: extra',
    ]);
  });

  describe.each([
    ['reset', validateResetPasswordBody, { code: 'code' }],
    ['change', validateChangePasswordBody, { currentPassword: 'old' }],
  ])('%s password', (_, validate, rest) => {
    it('requires a confirmation that equals the password', async () => {
      const password = 'secret';

      expect(
        await getMessages(validate({ ...rest, password, passwordConfirmation: password }))
      ).toEqual([]);
      expect(await getMessages(validate({ ...rest, password }))).toEqual([
        'passwordConfirmation is a required field',
      ]);

      for (const passwordConfirmation of ['', 'other']) {
        expect(await getMessages(validate({ ...rest, password, passwordConfirmation }))).toEqual([
          'Passwords do not match',
        ]);
      }
    });

    it('does not accept equal values that are not strings', async () => {
      expect(
        await getMessages(validate({ ...rest, password: 1, passwordConfirmation: 1 }))
      ).toHaveLength(2);
    });
  });

  it('runs the custom password rule, also when the password is missing', async () => {
    const body = { email: 'a@b.co', username: 'a' };
    const validatePassword = jest.fn(async () => false);

    expect(
      await getMessages(validateRegisterBody({ ...body, password: 'a' }, { validatePassword }))
    ).toEqual(['Password validation failed.']);
    expect(await getMessages(validateRegisterBody(body, { validatePassword }))).toEqual([
      'password is a required field',
      'Password validation failed.',
    ]);
  });
});

describe('user validation', () => {
  const user = { email: 'a@b.co', username: 'a', password: 'secret' };

  it('requires a role to create a user', async () => {
    for (const role of [
      1,
      'documentId',
      { connect: [{ id: 1 }] },
      { connect: [{ documentId: 'a' }] },
    ]) {
      expect(await getMessages(validateCreateUserBody({ ...user, role }))).toEqual([]);
    }

    expect(await getMessages(validateCreateUserBody(user))).toEqual(['role is a required field']);
    expect(await getMessages(validateCreateUserBody({ ...user, role: { connect: [] } }))).toEqual([
      'Users must have a role',
    ]);
    expect(await getMessages(validateCreateUserBody({ ...user, role: { connect: [{}] } }))).toEqual(
      ['Relation entry must include an id or documentId']
    );
  });

  it('accepts a partial update', async () => {
    for (const body of [{}, { username: 'b' }, { password: null }, { password: '' }, { role: 1 }]) {
      expect(await getMessages(validateUpdateUserBody(body))).toEqual([]);
    }

    expect(await getMessages(validateUpdateUserBody({ password: 1 }))).toEqual([
      'Password must be at least 1 character',
    ]);
    expect(await getMessages(validateUpdateUserBody({ email: '' }))).toEqual([
      'email must be at least 1 characters',
    ]);
  });

  it('does not remove the last role', async () => {
    const disconnect = [{ id: 1 }];

    for (const role of [{ disconnect }, { disconnect, connect: [] }]) {
      expect(await getMessages(validateUpdateUserBody({ role }))).toEqual(['Cannot remove role']);
    }

    for (const role of [{}, { disconnect: [] }, { disconnect, connect: [{ id: 2 }] }]) {
      expect(await getMessages(validateUpdateUserBody({ role }))).toEqual([]);
    }
  });
});
