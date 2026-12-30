'use strict';

const { z, schemas, validateSchema } = require('@strapi/utils');

const requiredEmail = () =>
  schemas
    .requiredString()
    .refine(schemas.isEmail, { error: schemas.withPath('must be a valid email') });

const createPasswordSchema = (config) =>
  schemas
    .requiredString()
    .refine((value) => new TextEncoder().encode(value).length <= 72, {
      error: 'Password must be less than 73 bytes',
    })
    .superRefine(
      async (value, ctx) => {
        if (typeof config?.validatePassword !== 'function') {
          return;
        }

        const addIssue = (message) => ctx.addIssue({ code: 'custom', message, input: value });

        try {
          const isValid = await config.validatePassword(value);
          if (!isValid) {
            addIssue('Password validation failed.');
          }
        } catch (error) {
          addIssue(error.message || 'An error occurred.');
        }
      },
      // The custom rule also runs, and reports its error, when the password is missing
      { when: ({ value }) => value === undefined || typeof value === 'string' }
    );

/** The confirmation must equal the password of the same body. */
const createPasswordConfirmationSchema = (body) =>
  z
    .string()
    .refine((value) => value === body?.password, {
      error: 'Passwords do not match',
      abort: true,
      when: ({ value }) => value !== undefined,
    })
    .min(1, { error: schemas.withPath('is a required field') });

const callbackSchema = z.looseObject({
  identifier: schemas.requiredString(),
  password: schemas.requiredString(),
});

const createRegisterSchema = (config) =>
  z.looseObject({
    email: requiredEmail(),
    username: schemas.requiredString(),
    password: createPasswordSchema(config),
  });

const sendEmailConfirmationSchema = z.looseObject({
  email: requiredEmail(),
});

const validateEmailConfirmationSchema = z.looseObject({
  confirmation: schemas.requiredString(),
});

const forgotPasswordSchema = z.strictObject({
  email: requiredEmail(),
});

const createResetPasswordSchema = (config) =>
  schemas.dynamic((body) =>
    z.strictObject({
      password: createPasswordSchema(config),
      passwordConfirmation: createPasswordConfirmationSchema(body),
      code: schemas.requiredString(),
    })
  );

const createChangePasswordSchema = (config) =>
  schemas.dynamic((body) =>
    z.strictObject({
      password: createPasswordSchema(config),
      passwordConfirmation: createPasswordConfirmationSchema(body),
      currentPassword: schemas.requiredString(),
    })
  );

module.exports = {
  validateCallbackBody: validateSchema(callbackSchema),
  validateRegisterBody: (payload, config) => validateSchema(createRegisterSchema(config))(payload),
  validateSendEmailConfirmationBody: validateSchema(sendEmailConfirmationSchema),
  validateEmailConfirmationBody: validateSchema(validateEmailConfirmationSchema),
  validateForgotPasswordBody: validateSchema(forgotPasswordSchema),
  validateResetPasswordBody: (payload, config) =>
    validateSchema(createResetPasswordSchema(config))(payload),
  validateChangePasswordBody: (payload, config) =>
    validateSchema(createChangePasswordSchema(config))(payload),
};
