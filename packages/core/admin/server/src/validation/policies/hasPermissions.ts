import _ from 'lodash';
import { schemas, validateSchema, z } from '@strapi/utils';

const actionSchema = schemas.dynamic((value) => {
  if (Array.isArray(value)) {
    return z.array(z.string().optional()).min(1).max(2);
  }

  if (_.isString(value)) {
    return schemas.requiredString();
  }

  return z
    .looseObject({ action: schemas.requiredString(), subject: z.string().optional() })
    .optional();
});

const hasPermissionsSchema = z.looseObject({ actions: z.array(actionSchema).optional() });

export const validateHasPermissionsInput = validateSchema(hasPermissionsSchema.optional());

export default {
  validateHasPermissionsInput,
};
