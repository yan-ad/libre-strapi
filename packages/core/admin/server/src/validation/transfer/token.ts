import { validateSchema, z } from '@strapi/utils';
import constants from '../../services/constants';
import { oneOf, required } from '../common-validators';

const name = z.string().min(1).max(constants.TOKEN_TEXT_MAX_LENGTH);
const description = z.string().max(constants.TOKEN_TEXT_MAX_LENGTH);
const permissions = z
  .array(oneOf(z.string(), Object.values(constants.TRANSFER_TOKEN_TYPE)).optional())
  .min(1);

const transferTokenCreationSchema = z.strictObject({
  name: required(name),
  description: description.optional(),
  permissions,
  lifespan: oneOf(
    z.number().nullable(),
    Object.values(constants.TRANSFER_TOKEN_LIFESPANS)
  ).optional(),
});

const transferTokenUpdateSchema = z.strictObject({
  name: name.optional(),
  description: description.nullish(),
  permissions: permissions.nullish(),
});

export const validateTransferTokenCreationInput = validateSchema(
  transferTokenCreationSchema.optional()
);
export const validateTransferTokenUpdateInput = validateSchema(
  transferTokenUpdateSchema.optional()
);

export default {
  validateTransferTokenCreationInput,
  validateTransferTokenUpdateInput,
};
