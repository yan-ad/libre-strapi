import { schemas, z } from '@strapi/utils';
import _, { snakeCase } from 'lodash';

import { modelTypes, typeKinds } from '../../services/constants';
import { getService } from '../../utils';
import { isValidKey, isValidCollectionName, oneOf } from './common';
import { getTypeValidator } from './types';
import { getRelationValidator } from './relations';

type ModelTypeInput = (typeof modelTypes)[keyof typeof modelTypes];

type CreateAttributesInput = {
  types: ReadonlyArray<string>;
  relations: ReadonlyArray<string>;
  modelType?: ModelTypeInput;
};

export const createSchema = (
  types: CreateAttributesInput['types'],
  relations: CreateAttributesInput['relations'],
  { modelType }: { modelType?: ModelTypeInput } = {}
) => {
  return z.strictObject({
    description: z.string().optional(),
    options: z.looseObject({ draftAndPublish: z.boolean().optional() }).optional(),
    pluginOptions: schemas.anyObject().optional(),
    collectionName: z.string().check(isValidCollectionName).nullish(),
    attributes: createAttributesValidator({ types, relations, modelType }),
    draftAndPublish: z.boolean().optional(),
    ...(modelType === modelTypes.CONTENT_TYPE && {
      kind: oneOf(
        [typeKinds.SINGLE_TYPE, typeKinds.COLLECTION_TYPE],
        z.string().nullable()
      ).optional(),
    }),
  });
};

const createAttributesValidator = ({ types, modelType, relations }: CreateAttributesInput) => {
  return schemas.dynamic((attributes) => {
    return z.looseObject(
      _.mapValues(attributes, (attribute, key) => {
        if (isForbiddenKey(key)) {
          return forbiddenValidator();
        }

        if (isConflictingKey(key, attributes)) {
          return conflictingKeysValidator(key);
        }

        if (_.isPlainObject(attribute) === false) {
          return notAnObjectValidator(key);
        }

        if (attribute.type === 'relation') {
          return getRelationValidator(attribute, relations).check(isValidKey(key));
        }

        if (_.has(attribute, 'type')) {
          return getTypeValidator(attribute, { types, modelType, attributes }).check(
            isValidKey(key)
          );
        }

        return typeOrRelationValidator;
      }),
      { error: ({ input }) => (input === undefined ? 'attributes.required' : undefined) }
    );
  });
};

const isConflictingKey = (key: string, attributes: Record<string, any>) => {
  const snakeCaseKey = snakeCase(key);

  return Object.keys(attributes).some((existingKey) => {
    if (existingKey === key) return false; // don't compare against itself
    return snakeCase(existingKey) === snakeCaseKey;
  });
};

const isForbiddenKey = (key: string) => {
  return getService('builder').isReservedAttributeName(key);
};

const rejectWith = (message: string) => z.any().refine(() => false, { error: message });

const forbiddenValidator = () => {
  const reservedNames = [...getService('builder').getReservedNames().attributes];

  return rejectWith(`Attribute keys cannot be one of ${reservedNames.join(', ')}`);
};

const conflictingKeysValidator = (key: string) =>
  rejectWith(`Attribute ${key} conflicts with an existing key`);

const notAnObjectValidator = (key: string) => rejectWith(`Attribute ${key} must be an object`);

const typeOrRelationValidator = rejectWith('Attribute must have either a type or a target');
