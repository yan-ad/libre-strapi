import * as z from 'zod/v4';

import { translatedErrors } from '../../../../utils/translatedErrors';
import { requiredString } from '../../../../utils/validation';

export const API_TOKEN_TYPE = 'api-token';
export const TRANSFER_TOKEN_TYPE = 'transfer-token';

/** The fields that every token form has. */
export const TOKEN_FIELDS = {
  name: requiredString(translatedErrors.required.id).max(100, {
    error: 'name must be at most 100 characters',
  }),
  description: z.string().nullish(),
  // The select and the API give the number as a string
  lifespan: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    z
      .number({ error: translatedErrors.required.id })
      .refine(Number.isInteger, { error: 'lifespan must be an integer' })
      .min(0, { error: 'lifespan must be greater than or equal to 0' })
      .nullable()
  ),
};

export const apiTokenInformationSchema = z.looseObject({
  ...TOKEN_FIELDS,
  // Empty until the user picks a type
  type: z
    .enum(['', 'read-only', 'full-access', 'custom'], {
      error: 'type must be one of the following values: read-only, full-access, custom',
    })
    .optional(),
});
