import { schemas as commonSchemas, validateSchema, z } from '@strapi/utils';
import validators, { required } from './common-validators';

const userCreationSchema = z.strictObject({
  email: required(validators.email),
  firstname: required(validators.firstname),
  lastname: validators.lastname.optional(),
  roles: validators.roles.optional(),
  preferedLanguage: z.string().nullish(),
});

const profileUpdateSchema = z
  .strictObject({
    email: validators.email.optional(),
    firstname: validators.firstname.optional(),
    lastname: validators.lastname.nullish(),
    username: validators.username.nullish(),
    password: validators.password.optional(),
    currentPassword: z.string().optional(),
    preferedLanguage: z.string().nullish(),
  })
  .superRefine(
    // A new password needs the current one. This also runs when another key is invalid.
    (value: { password?: unknown; currentPassword?: unknown } | null | undefined, ctx) => {
      if (value?.password === undefined) {
        return;
      }

      if (value.currentPassword === undefined || value.currentPassword === '') {
        ctx.addIssue({
          code: 'custom',
          message: 'currentPassword is a required field',
          path: ['currentPassword'],
          input: value.currentPassword,
        });
      }
    },
    { when: () => true }
  );

const userUpdateSchema = z.strictObject({
  email: validators.email.optional(),
  firstname: validators.firstname.optional(),
  lastname: validators.lastname.nullish(),
  username: validators.username.nullish(),
  password: validators.password.optional(),
  isActive: z.boolean().optional(),
  roles: validators.roles.optional(),
});

const usersDeleteSchema = z.strictObject({
  ids: z.array(commonSchemas.strapiID().optional()).min(1),
});

export const validateUserCreationInput = validateSchema(userCreationSchema.optional());
export const validateProfileUpdateInput = validateSchema(profileUpdateSchema.optional());
export const validateUserUpdateInput = validateSchema(userUpdateSchema.optional());
export const validateUsersDeleteInput = validateSchema(usersDeleteSchema.optional());
export const schemas = {
  userCreationSchema,
  usersDeleteSchema,
  userUpdateSchema,
};

export default {
  validateUserCreationInput,
  validateProfileUpdateInput,
  validateUserUpdateInput,
  validateUsersDeleteInput,
  schemas,
};
