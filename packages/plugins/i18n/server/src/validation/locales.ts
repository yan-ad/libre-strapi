import { validateSchema, z } from '@strapi/utils';

import { isoLocales } from '../constants';

const allowedLocaleCodes = isoLocales.map((locale) => locale.code);

const createLocaleSchema = z.strictObject({
  name: z.string().max(50).nullish(),
  code: z.enum(allowedLocaleCodes),
  isDefault: z.boolean(),
});

const updateLocaleSchema = z.strictObject({
  name: z.string().min(1).max(50).nullish(),
  isDefault: z.boolean().optional(),
});

const validateCreateLocaleInput = validateSchema(createLocaleSchema);
const validateUpdateLocaleInput = validateSchema(updateLocaleSchema);

export { validateCreateLocaleInput, validateUpdateLocaleInput };
