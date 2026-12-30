import { get, has, isPlainObject, snakeCase } from 'lodash';

import { schemas, strings, validateSchema, z } from '@strapi/utils';

import type { Struct, UID } from '@strapi/types';

import type { NestedComponentInput } from '../../services/components';
import { getService } from '../../utils';
import { modelTypes, DEFAULT_TYPES, typeKinds } from '../../services/constants';
import { oneOf } from './common';
import { createSchema } from './model-schema';
import { removeEmptyDefaults, removeDeletedUIDTargetFields } from './data-transform';
import { nestedComponentSchema } from './component';

// Input flattens some fields of the "info" into the root type
export type CreateContentTypeInput = {
  uid?: UID.ContentType;
  contentType?: Partial<Struct.ContentTypeSchema> & Partial<Struct.ContentTypeSchemaInfo>;
  components?: NestedComponentInput[];
  singularName: Struct.ContentTypeSchemaInfo['singularName'];
  attributes: Struct.SchemaAttributes & Record<string, any>;
  kind: Struct.ContentTypeKind;
  collectionName?: Struct.CollectionTypeSchema['collectionName'];
  pluralName: Struct.ContentTypeSchemaInfo['pluralName'];
  displayName: Struct.ContentTypeSchemaInfo['displayName'];
  description?: Struct.ContentTypeSchemaInfo['description'];
  options?: Struct.SchemaOptions;
  draftAndPublish?: Struct.SchemaOptions['draftAndPublish'];
  pluginOptions?: Struct.ContentTypeSchema['pluginOptions'];
  config?: object;
  plugin?: string;
};

/**
 * Allowed relation per type kind
 */
const VALID_RELATIONS = {
  [typeKinds.SINGLE_TYPE]: [
    'oneToOne',
    'oneToMany',
    'morphOne',
    'morphMany',
    'morphToOne',
    'morphToMany',
  ],
  [typeKinds.COLLECTION_TYPE]: [
    'oneToOne',
    'oneToMany',
    'manyToOne',
    'manyToMany',
    'morphOne',
    'morphMany',
    'morphToOne',
    'morphToMany',
  ],
} as const;

/**
 * Allowed types
 */
const VALID_TYPES = [...DEFAULT_TYPES, 'uid', 'component', 'dynamiczone', 'customField'];

/**
 * Returns a schema to validate a content type payload
 */
const createContentTypeSchema = (data: CreateContentTypeInput, { isEdition = false } = {}) => {
  const kind: keyof typeof VALID_RELATIONS = get(
    data,
    'contentType.kind',
    typeKinds.COLLECTION_TYPE
  );

  const contentTypeSchema = createSchema(VALID_TYPES, VALID_RELATIONS[kind] || [], {
    modelType: modelTypes.CONTENT_TYPE,
  })
    .extend({
      displayName: requiredName(),
      singularName: requiredName()
        .check(nameIsAvailable(isEdition))
        .check(forbiddenContentTypeNameValidator())
        .check(isKebabCase),
      pluralName: requiredName()
        .check(nameIsAvailable(isEdition))
        .check(nameIsNotExistingCollectionName(isEdition)) // TODO: v5: require singularName to not match a collection name
        .check(forbiddenContentTypeNameValidator())
        .check(isKebabCase),
    })
    // Accept unknown properties, so that plugins can add options as top-level attributes
    .loose()
    .refine((value) => value.singularName !== value.pluralName, {
      error: 'contentType: singularName and pluralName should be different',
      // Runs even when a field is invalid. A missing content type throws a TypeError here, which
      // the controller sends as the error of the request.
      when: ({ value }) => value === undefined || isPlainObject(value),
    });

  return z.strictObject({
    contentType: contentTypeSchema,
    components: nestedComponentSchema,
  });
};

/** Resolves with the input itself: parsing copies it, with its keys in another order. */
const validateInput = async <TInput extends CreateContentTypeInput>(
  data: TInput,
  options?: { isEdition: boolean }
): Promise<TInput> => {
  await validateSchema(createContentTypeSchema(data, options))(data);

  return data;
};

/**
 * Validator for content type creation
 */
export const validateContentTypeInput = <TInput extends CreateContentTypeInput>(data: TInput) => {
  return validateInput(data);
};

/**
 * Validator for content type edition
 */
export const validateUpdateContentTypeInput = <TInput extends CreateContentTypeInput>(
  data: TInput
) => {
  if (has(data, 'contentType')) {
    removeEmptyDefaults(data.contentType);
    removeDeletedUIDTargetFields(data.contentType as Struct.ContentTypeSchema);
  }

  if (has(data, 'components') && Array.isArray(data.components)) {
    data.components.forEach((comp) => {
      if (has(comp, 'uid')) {
        removeEmptyDefaults(comp);
      }
    });
  }

  return validateInput(data, { isEdition: true });
};

// An empty name breaks both rules, and API clients get both messages
const requiredName = () =>
  z
    .string()
    .min(1)
    .min(1, { error: schemas.withPath('is a required field') });

const isKebabCase = z.refine<string>((value) => value === '' || strings.isKebabCase(value), {
  error: schemas.withPath('is not in kebab case (an-example-of-kebab-case)'),
});

const forbiddenContentTypeNameValidator = () => {
  const reservedNames = getService('builder').getReservedNames().models;

  return z.refine<string>((value) => !getService('builder').isReservedModelName(value), {
    error: `Content Type name cannot be one of ${reservedNames.join(', ')}`,
  });
};

const isNotUsed = (usedNames: Array<string | undefined>, isEdition: boolean) =>
  z.refine<string>(
    (value) =>
      // don't check on edition
      isEdition ||
      // compare snake case to check the actual column names that will be used in the database
      usedNames.every((usedName) => snakeCase(usedName) !== snakeCase(value)),
    {
      error: ({ input }) =>
        `contentType: name \`${input}\` is already being used by another content type.`,
    }
  );

const nameIsAvailable = (isEdition: boolean) =>
  isNotUsed(
    Object.values(strapi.contentTypes).flatMap((ct) => [
      ct.info?.singularName,
      ct.info?.pluralName,
    ]),
    isEdition
  );

const nameIsNotExistingCollectionName = (isEdition: boolean) =>
  isNotUsed(
    Object.values(strapi.contentTypes).map((ct) => ct.collectionName),
    isEdition
  );

/**
 * Validates type kind
 */
const kindSchema = oneOf([typeKinds.SINGLE_TYPE, typeKinds.COLLECTION_TYPE]).optional();

export const validateKind = validateSchema(kindSchema);
