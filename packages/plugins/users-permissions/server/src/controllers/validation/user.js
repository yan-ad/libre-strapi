'use strict';

const { z, schemas, validateSchema } = require('@strapi/utils');

const deleteRoleSchema = z.looseObject({
  role: schemas.strapiID(),
});

// A role relation entry may be referenced by numeric `id` (legacy) or by
// `documentId` (the v5 default), but must carry at least one of them.
const roleRelationEntrySchema = z
  .looseObject({ id: schemas.strapiID().optional(), documentId: schemas.strapiID().optional() })
  .refine((entry) => entry.id != null || entry.documentId != null, {
    error: 'Relation entry must include an id or documentId',
  });

const createUserBodySchema = z.looseObject({
  email: schemas
    .requiredString()
    .refine(schemas.isEmail, { error: schemas.withPath('must be a valid email') }),
  username: schemas.requiredString().min(1),
  password: schemas.requiredString().min(1),
  role: schemas.dynamic((value) =>
    typeof value === 'object'
      ? z.looseObject({
          connect: z.array(roleRelationEntrySchema).min(1, { error: 'Users must have a role' }),
        })
      : schemas.strapiID()
  ),
});

const updateUserBodySchema = z.looseObject({
  email: schemas.email().min(1).optional(),
  username: z.string().min(1).optional(),
  password: z
    .any()
    .refine((value) => value == null || typeof value === 'string', {
      error: 'Password must be at least 1 character',
    })
    .optional(),
  role: schemas
    .dynamic((value) =>
      typeof value === 'object'
        ? z.looseObject({
            // connect/disconnect are each optional (matching core relation inputs),
            // but a role must remain: reject disconnecting every role without
            // connecting a replacement.
            connect: z.array(roleRelationEntrySchema).optional(),
            disconnect: z
              .array(roleRelationEntrySchema)
              .refine((disconnect) => disconnect.length === 0 || value.connect?.length > 0, {
                error: 'Cannot remove role',
                when: ({ value: disconnect }) => Array.isArray(disconnect),
              })
              .optional(),
          })
        : schemas.strapiID()
    )
    .optional(),
});

module.exports = {
  validateCreateUserBody: validateSchema(createUserBodySchema),
  validateUpdateUserBody: validateSchema(updateUserBodySchema),
  validateDeleteRoleBody: validateSchema(deleteRoleSchema),
};
