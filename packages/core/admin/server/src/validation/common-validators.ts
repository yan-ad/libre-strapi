import { schemas, validateSchemaSync, z } from '@strapi/utils';
import _, { isEmpty, has } from 'lodash';

import { getService } from '../utils';
import actionDomain, { type Action } from '../domain/action';
import { checkFieldsAreCorrectlyNested, checkFieldsDontHaveDuplicates } from './common-functions';
import constants from '../services/constants';
import { formatPath } from './action-provider';

const getActionFromProvider = (actionId: string) => {
  return getService('permission').actionProvider.get(actionId);
};

const isRequired = { error: schemas.withPath('is a required field') };

/** Adds the "required" rule to a string that already has other rules. */
export const required = (schema: z.ZodString) => schema.min(1, isRequired);

/**
 * One of the listed values. A value of another type gets two errors, its type and the list, as API
 * clients have always received.
 */
export const oneOf = <TSchema extends z.ZodType, const TValue>(
  schema: TSchema,
  values: readonly TValue[]
) =>
  schema.refine((value) => value === undefined || (values as readonly unknown[]).includes(value), {
    error: schemas.withPath(`must be one of the following values: ${values.join(', ')}`),
    when: () => true,
  }) as unknown as z.ZodType<TValue>;

export const email = schemas
  .email()
  .refine((value) => value === value.toLowerCase(), {
    error: schemas.withPath('must be a lowercase string'),
  })
  .max(constants.USER_TEXT_MAX_LENGTH);

export const firstname = z
  .string()
  .refine((value) => value === value.trim(), {
    error: schemas.withPath('must be a trimmed string'),
  })
  .min(1)
  .max(constants.USER_TEXT_MAX_LENGTH);

export const lastname = z.string().max(constants.USER_TEXT_MAX_LENGTH);

export const username = z.string().min(1).max(constants.USER_TEXT_MAX_LENGTH);

export const password = z
  .string()
  .min(8)
  .refine((value) => new TextEncoder().encode(value).length <= 72, {
    error: schemas.withPath('must be less than 73 bytes'),
  })
  .regex(/[a-z]/, { error: schemas.withPath('must contain at least one lowercase character') })
  .regex(/[A-Z]/, { error: schemas.withPath('must contain at least one uppercase character') })
  .regex(/\d/, { error: schemas.withPath('must contain at least one number') });

export const roles = z.array(schemas.strapiID().optional()).min(1);

// Not the UUID check of zod: it accepts more versions than this one
const UUID_REGEX =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|00000000-0000-0000-0000-000000000000)$/i;

export const deviceId = z
  .string()
  .regex(UUID_REGEX, { error: schemas.withPath('must be a valid UUID') });

export const arrayOfConditionNames = z.array(z.string().optional()).refine(
  (value) => {
    const ids = strapi.service('admin::permission').conditionProvider.keys();
    return _.difference(value, ids).length === 0;
  },
  { error: `contains conditions that don't exist` }
);

export const permissionsAreEquals = (a: any, b: any) =>
  a.action === b.action && (a.subject === b.subject || (_.isNil(a.subject) && _.isNil(b.subject)));

const checkNoDuplicatedPermissions = (permissions: unknown) =>
  !Array.isArray(permissions) ||
  permissions.every((permA, i) =>
    permissions
      .slice(i + 1)
      .every((permB) => !permA || !permB || !permissionsAreEquals(permA, permB))
  );

const fieldsPropertySchema = z
  .array(z.string().optional())
  .refine(checkFieldsAreCorrectlyNested, { error: 'Fields format are incorrect (bad nesting).' })
  .refine(checkFieldsDontHaveDuplicates, { error: 'Fields format are incorrect (duplicates).' })
  .nullish();

const validateFieldsProperty = validateSchemaSync(fieldsPropertySchema);

const isPlainValue = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isValidSubject = (action: Action | undefined, subject: unknown) => {
  if (!action) {
    return true;
  }

  if (action.subjects == null) {
    return subject == null;
  }

  return Array.isArray(action.subjects) && subject != null
    ? action.subjects.includes(subject as string)
    : false;
};

const hasValidStructure = (action: Action | undefined, properties: Record<string, unknown>) => {
  const hasNoProperties = isEmpty(properties);

  if (!has(action, 'options.applyToProperties')) {
    return hasNoProperties;
  }

  if (hasNoProperties) {
    return true;
  }

  const applyToProperties: unknown = action?.options?.applyToProperties;

  return (
    Array.isArray(applyToProperties) &&
    Object.keys(properties).every((property) => applyToProperties.includes(property))
  );
};

/** The error message of `properties.fields`, or null when it is valid. */
const getFieldsError = (action: Action | undefined, properties: Record<string, unknown>) => {
  if (!action || !actionDomain.appliesToProperty('fields', action)) {
    return null;
  }

  try {
    validateFieldsProperty(properties.fields);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

// `error` writes the message of an issue that sets none, once its full path is known. It works for
// every check, but the type of `superRefine` leaves it out.
const permissionCheckParams = {
  error: ({ path }: { path?: readonly PropertyKey[] }) =>
    `Invalid property set at ${formatPath(path ?? [])}`,
  when: () => true,
} as z.core.$ZodSuperRefineParams;

export const permission = z
  .strictObject({
    action: schemas.requiredString().refine((actionId) => getActionFromProvider(actionId) != null, {
      error: 'action is not an existing permission action',
    }),
    actionParameters: schemas.anyObject().nullish(),
    subject: z.string().nullish(),
    properties: schemas.anyObject().optional(),
    conditions: z.array(z.string().optional()).optional(),
  })
  .superRefine(
    // The subject and the properties depend on the action, so the parent object checks them. It
    // does so even when another key is invalid, to report every error at once.
    (value: unknown, ctx) => {
      if (!isPlainValue(value)) {
        return;
      }

      const { subject, properties } = value;
      const action = getActionFromProvider(value.action as string) as Action | undefined;

      if ((subject == null || typeof subject === 'string') && !isValidSubject(action, subject)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Invalid subject submitted',
          path: ['subject'],
          input: subject,
        });
      }

      if (!isPlainValue(properties)) {
        return;
      }

      if (!hasValidStructure(action, properties)) {
        ctx.addIssue({
          code: 'custom',
          path: ['properties'],
          input: properties,
        });
      }

      const fieldsError = getFieldsError(action, properties);

      if (fieldsError !== null) {
        ctx.addIssue({
          code: 'custom',
          message: fieldsError,
          path: ['properties', 'fields'],
          input: properties,
        });
      }
    },
    permissionCheckParams
  );

export const updatePermissions = z.strictObject({
  permissions: z.array(permission.optional()).refine(checkNoDuplicatedPermissions, {
    error: 'Some permissions are duplicated (same action and subject)',
    when: () => true,
  }),
});

export default {
  email,
  firstname,
  lastname,
  username,
  password,
  roles,
  arrayOfConditionNames,
  permission,
  updatePermissions,
};
