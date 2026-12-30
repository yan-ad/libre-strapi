import { schemas, validateSchema, z } from '@strapi/utils';

const validateGetNonLocalizedAttributesSchema = schemas.dynamic((body) =>
  z.strictObject({
    model: schemas.requiredString(),
    id:
      strapi.contentType(body?.model)?.kind === 'singleType'
        ? schemas.strapiID().nullish()
        : schemas.strapiID(),
    locale: schemas.requiredString(),
  })
);

const validateGetNonLocalizedAttributesInput = validateSchema(
  validateGetNonLocalizedAttributesSchema
);

const validateFillFromLocaleInputSchema = schemas.dynamic((body) =>
  z.strictObject({
    documentId:
      body?.collectionType === 'single-types' ? z.string().nullish() : schemas.requiredString(),
    sourceLocale: schemas.requiredString(),
    targetLocale: schemas.requiredString(),
    collectionType: z.enum(['collection-types', 'single-types']),
  })
);

const validateFillFromLocaleInput = validateSchema(validateFillFromLocaleInputSchema);

export { validateGetNonLocalizedAttributesInput, validateFillFromLocaleInput };
