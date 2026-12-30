import { intlError, isEmail, translatedErrors } from '@strapi/strapi/admin';
import * as z from 'zod/v4';

const REQUIRED = intlError({
  id: translatedErrors.required.id,
  defaultMessage: 'This field is required',
});

const INVALID_EMAIL = intlError(translatedErrors.email);

const requiredString = () => z.string({ error: REQUIRED }).min(1, { error: REQUIRED });

const schema = z.looseObject({
  options: z.looseObject({
    from: z.looseObject({
      name: requiredString(),
      email: requiredString().refine(isEmail, { error: INVALID_EMAIL }),
    }),
    response_email: z.string().refine(isEmail, { error: INVALID_EMAIL }).optional(),
    object: requiredString(),
    message: requiredString(),
  }),
});

export default schema;
