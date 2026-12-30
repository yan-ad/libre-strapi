import { schemas, validateSchemaSync, z } from '@strapi/utils';

const { anyArray, anyFunction, anyObject, dynamic } = schemas;

const strapiServerSchema = z.strictObject({
  bootstrap: anyFunction().optional(),
  destroy: anyFunction().optional(),
  register: anyFunction().optional(),
  config: anyObject().optional(),
  routes: dynamic((value) => (Array.isArray(value) ? anyArray() : anyObject().optional())),
  controllers: anyObject().optional(),
  services: anyObject().optional(),
  policies: anyObject().optional(),
  middlewares: anyObject().optional(),
  contentTypes: anyObject().optional(),
});

const validateModule = validateSchemaSync(strapiServerSchema);

export { validateModule };
