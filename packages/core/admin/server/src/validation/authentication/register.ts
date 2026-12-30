import { schemas, validateSchema, z } from '@strapi/utils';
import validators, { deviceId, required } from '../common-validators';

const session = {
  deviceId: deviceId.optional(),
  rememberMe: z.boolean().optional(),
};

const registrationSchema = z.strictObject({
  registrationToken: schemas.requiredString(),
  userInfo: z.strictObject({
    firstname: required(validators.firstname),
    lastname: validators.lastname.nullish(),
    password: required(validators.password),
  }),
  ...session,
});

const registrationInfoQuerySchema = z.strictObject({
  registrationToken: schemas.requiredString(),
});

const adminRegistrationSchema = z.strictObject({
  email: required(validators.email),
  firstname: required(validators.firstname),
  lastname: validators.lastname.nullish(),
  password: required(validators.password),
  ...session,
});

export const validateRegistrationInput = validateSchema(registrationSchema.optional());
export const validateRegistrationInfoQuery = validateSchema(registrationInfoQuerySchema);
export const validateAdminRegistrationInput = validateSchema(adminRegistrationSchema);

export default {
  validateRegistrationInput,
  validateRegistrationInfoQuery,
  validateAdminRegistrationInput,
};
