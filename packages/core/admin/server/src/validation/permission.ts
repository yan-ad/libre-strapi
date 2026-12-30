import { schemas, validateSchema, z } from '@strapi/utils';
import { getService } from '../utils';
import validators from './common-validators';

const checkPermissionsSchema = z.looseObject({
  permissions: z
    .array(
      z
        .strictObject({
          action: schemas.requiredString(),
          subject: z.string().nullish(),
          field: z.string().optional(),
        })
        .optional()
    )
    .optional(),
});

const actionsExistSchema = z
  .array(z.looseObject({ conditions: z.array(z.string().optional()).optional() }))
  .superRefine(
    (permissions: any, ctx) => {
      const existingActions = getService('permission').actionProvider.values();
      const failIndex = permissions.findIndex(
        (permission: any) =>
          !existingActions.some(
            (action: any) =>
              action.actionId === permission?.action &&
              (action.section !== 'contentTypes' || action.subjects.includes(permission.subject))
          )
      );

      if (failIndex !== -1) {
        ctx.addIssue({
          code: 'custom',
          message: `[${failIndex}] is not an existing permission action`,
          path: ['permissions'],
          input: permissions,
        });
      }
    },
    // Also runs when an item is invalid, to report every error at once
    { when: ({ value }) => Array.isArray(value) }
  );

export const validatePermissionsExist = validateSchema(actionsExistSchema);
export const validateCheckPermissionsInput = validateSchema(checkPermissionsSchema.optional());
export const validatedUpdatePermissionsInput = validateSchema(validators.updatePermissions);

export default {
  validatedUpdatePermissionsInput,
  validatePermissionsExist,
  validateCheckPermissionsInput,
};
