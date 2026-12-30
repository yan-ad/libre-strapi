import { validateSchema, z } from '@strapi/utils';
import constants from '../services/constants';
import { oneOf, permission, required } from './common-validators';

const name = z.string().min(1).max(constants.TOKEN_TEXT_MAX_LENGTH);
const description = z.string().max(constants.TOKEN_TEXT_MAX_LENGTH);
const adminPermissions = z.array(permission.optional());

const adminTokenCreationSchema = z.strictObject({
  kind: oneOf(z.string(), ['admin']).optional(),
  name: required(name),
  description: description.optional(),
  lifespan: oneOf(z.number().nullable(), Object.values(constants.API_TOKEN_LIFESPANS)).optional(),
  adminPermissions: adminPermissions.optional(),
  // adminUserOwner is set by the controller from ctx.state.user (full user object) or a strapiID from body
  adminUserOwner: z.any().optional(),
});

const adminTokenUpdateSchema = z.strictObject({
  name: name.optional(),
  description: description.nullish(),
  adminPermissions: adminPermissions.nullish(),
});

export const validateAdminTokenCreationInput = validateSchema(adminTokenCreationSchema.optional());
export const validateAdminTokenUpdateInput = validateSchema(adminTokenUpdateSchema.optional());
