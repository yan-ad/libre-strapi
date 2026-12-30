import { schemas, validateSchema, z } from '@strapi/utils';
import type { Data } from '@strapi/types';
import constants from '../services/constants';
import { required } from './common-validators';

const { ROLE_TEXT_MAX_LENGTH } = constants;

const name = z.string().min(1).max(ROLE_TEXT_MAX_LENGTH);
const description = z.string().max(ROLE_TEXT_MAX_LENGTH).nullish();

/** The reason why the roles can't be deleted, or null. */
const getDeletionError = async (ids: unknown): Promise<string | null> => {
  try {
    await strapi.service('admin::role').checkRolesIdForDeletion(ids as Data.ID[]);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

const roleCreateSchema = z.strictObject({ name: required(name), description });

const rolesDeleteSchema = z.strictObject({
  ids: z
    .array(schemas.strapiID().optional())
    .min(1)
    .superRefine(
      async (ids, ctx) => {
        const message = await getDeletionError(ids);

        if (message !== null) {
          ctx.addIssue({ code: 'custom', message, input: ids });
        }
      },
      // Also runs when an id has a wrong type, to report every error at once
      { when: ({ value }) => Array.isArray(value) }
    ),
});

const roleDeleteSchema = schemas.strapiID().superRefine(async (id, ctx) => {
  const message = await getDeletionError([id]);

  if (message !== null) {
    ctx.addIssue({ code: 'custom', message, path: ['id'], input: id });
  }
});

const roleUpdateSchema = z.strictObject({ name: name.optional(), description });

export const validateRoleCreateInput = validateSchema(roleCreateSchema.optional());
export const validateRoleUpdateInput = validateSchema(roleUpdateSchema.optional());
export const validateRolesDeleteInput = validateSchema(rolesDeleteSchema.optional());
export const validateRoleDeleteInput = validateSchema(roleDeleteSchema);

export default {
  validateRoleUpdateInput,
  validateRoleCreateInput,
  validateRolesDeleteInput,
  validateRoleDeleteInput,
};
