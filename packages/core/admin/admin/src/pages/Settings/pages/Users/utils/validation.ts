import * as z from 'zod/v4';

import {
  always,
  checkConfirmPassword,
  withPasswordRules,
} from '../../../../../utils/passwordValidation';
import { translatedErrors } from '../../../../../utils/translatedErrors';
import { intlError, isEmail, requiredString } from '../../../../../utils/validation';

const REQUIRED = { id: translatedErrors.required.id, defaultMessage: 'This field is required' };

const requiredError = intlError(REQUIRED);

const emptyToUndefined = (value: unknown) => (value === '' || value === null ? undefined : value);

/**
 * @description The fields of a user form. Wrap them in `z.looseObject()`, and add
 * `checkUserPasswords` to it with `superRefine`.
 */
const COMMON_USER_SCHEMA = {
  firstname: z.string({ error: requiredError }).trim().min(1, { error: requiredError }),
  lastname: z.string().nullish(),
  email: requiredString(REQUIRED)
    .refine(isEmail, { error: intlError(translatedErrors.email) })
    .toLowerCase(),
  username: z
    .string()
    .nullish()
    .transform((value) => (value === '' ? undefined : value)),
  // An empty password means that the user did not change it
  password: z
    .preprocess(
      emptyToUndefined,
      withPasswordRules(z.string(), {
        minLength: translatedErrors.minLength.defaultMessage,
        lowercase: 'Password must contain at least one lowercase character',
        uppercase: 'Password must contain at least one uppercase character',
        number: 'Password must contain at least one number',
      }).optional()
    )
    .optional(),
  confirmPassword: z
    .string()
    .nullish()
    .transform((value) => (value === '' ? null : value)),
};

/** The confirmation must match the password, and is required with a new password. */
const checkUserPasswords = checkConfirmPassword({
  isRequired: Boolean,
  message: REQUIRED.defaultMessage,
  minLength: 8,
});

/** At least one role. */
const ROLES_SCHEMA = z.array(z.any(), { error: requiredError }).min(1, { error: requiredError });

export { always, checkUserPasswords, COMMON_USER_SCHEMA, ROLES_SCHEMA };
