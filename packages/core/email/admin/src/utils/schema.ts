import { isEmail, translatedErrors } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

export const schema = z.looseObject({
  email: z
    .string({ error: translatedErrors.required.id })
    .min(1, { error: translatedErrors.required.id })
    .refine(isEmail, { error: translatedErrors.email.id }),
});
