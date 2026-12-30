import { validateSchema, z } from '@strapi/utils';
import constants from '../services/constants';
import { oneOf, required } from './common-validators';

const name = z.string().min(1).max(constants.TOKEN_TEXT_MAX_LENGTH);
const description = z.string().max(constants.TOKEN_TEXT_MAX_LENGTH);
const type = oneOf(z.string(), Object.values(constants.API_TOKEN_TYPE));
const permissions = z.array(z.string().optional());

const apiTokenCreationSchema = z.strictObject({
  kind: oneOf(z.string(), ['content-api']).optional(),
  name: required(name),
  description: description.optional(),
  type: type.optional(),
  permissions: permissions.nullish(),
  lifespan: oneOf(z.number().nullable(), Object.values(constants.API_TOKEN_LIFESPANS)).optional(),
});

const apiTokenUpdateSchema = z.strictObject({
  name: name.optional(),
  description: description.nullish(),
  type: type.optional(),
  permissions: permissions.nullish(),
});

export const validateApiTokenCreationInput = validateSchema(apiTokenCreationSchema.optional());
export const validateApiTokenUpdateInput = validateSchema(apiTokenUpdateSchema.optional());

export default {
  validateApiTokenCreationInput,
  validateApiTokenUpdateInput,
};
