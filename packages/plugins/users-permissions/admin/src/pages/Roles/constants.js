import { translatedErrors } from '@strapi/strapi/admin';
import * as z from 'zod/v4';

const requiredString = () =>
  z.string({ error: translatedErrors.required.id }).min(1, { error: translatedErrors.required.id });

export const createRoleSchema = z.looseObject({
  name: requiredString(),
  description: requiredString(),
});
