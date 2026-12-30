import * as z from 'zod/v4';

import { getByteSize } from './strings';
import { translatedErrors } from './translatedErrors';
import { intlError } from './validation';

import type { IntlErrorMessage } from './validation';

interface PasswordMessages {
  minLength: string;
  lowercase: string;
  uppercase: string;
  number: string;
}

/** The rules of a new password, in the order in which their messages show. */
const withPasswordRules = (schema: z.ZodString, messages: PasswordMessages) =>
  schema
    .min(8, {
      error: intlError({
        id: translatedErrors.minLength.id,
        defaultMessage: messages.minLength,
        values: { min: 8 },
      }),
    })
    // bcrypt has a max length of 72 bytes (not characters!)
    .refine((value) => getByteSize(value) <= 72, {
      error: intlError({
        id: 'components.Input.error.contain.maxBytes',
        defaultMessage: 'Password must be less than 73 bytes',
      }),
    })
    .regex(/[a-z]/, {
      error: intlError({
        id: 'components.Input.error.contain.lowercase',
        defaultMessage: messages.lowercase,
      }),
    })
    .regex(/[A-Z]/, {
      error: intlError({
        id: 'components.Input.error.contain.uppercase',
        defaultMessage: messages.uppercase,
      }),
    })
    .regex(/\d/, {
      error: intlError({
        id: 'components.Input.error.contain.number',
        defaultMessage: messages.number,
      }),
    });

/** The required password of the register and reset password pages. */
const requiredPassword = () =>
  withPasswordRules(
    z.string({
      error: intlError({
        id: translatedErrors.required.id,
        defaultMessage: 'Password is required',
      }),
    }),
    {
      minLength: 'Password must be at least 8 characters',
      lowercase: 'Password must contain at least 1 lowercase letter',
      uppercase: 'Password must contain at least 1 uppercase letter',
      number: 'Password must contain at least 1 number',
    }
  );

interface ConfirmPasswordOptions {
  isRequired: (password: unknown) => boolean;
  /** The message of a missing confirmation. */
  message: string;
  /** Also reports a confirmation that is too short. */
  minLength?: number;
}

/**
 * Compares `confirmPassword` with `password`, on the object that holds both. Pass it to
 * `superRefine` with `always`, so that it also runs when another field is invalid.
 */
const checkConfirmPassword =
  ({ isRequired, message, minLength }: ConfirmPasswordOptions) =>
  (values: unknown, ctx: z.core.$RefinementCtx) => {
    const { password, confirmPassword } = (values ?? {}) as Record<string, unknown>;

    const addError = (error: IntlErrorMessage) =>
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        input: confirmPassword,
        message: intlError(error),
      });

    if (confirmPassword !== undefined && confirmPassword !== null && confirmPassword !== password) {
      addError({
        id: 'components.Input.error.password.noMatch',
        defaultMessage: 'Passwords must match',
      });

      return;
    }

    if (!confirmPassword && isRequired(password)) {
      addError({ id: translatedErrors.required.id, defaultMessage: message });
    }

    if (
      minLength !== undefined &&
      typeof confirmPassword === 'string' &&
      confirmPassword.length < minLength
    ) {
      addError({ ...translatedErrors.minLength, values: { min: minLength } });
    }
  };

const always = { when: () => true };

export { always, checkConfirmPassword, requiredPassword, withPasswordRules };
