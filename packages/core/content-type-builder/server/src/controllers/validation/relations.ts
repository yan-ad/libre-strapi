import { schemas, z } from '@strapi/utils';
import type { Schema, UID } from '@strapi/types';
import { typeKinds, coreUids } from '../../services/constants';
import { isValidName, oneOf } from './common';

const STRAPI_USER_RELATIONS = ['oneToOne', 'oneToMany'];

const relationSchema = (
  attribute: Schema.Attribute.Relation,
  allowedRelations: ReadonlyArray<string>
) => {
  const { target, targetAttribute } = attribute as { target?: string; targetAttribute?: string };
  const isUserRelation = target === coreUids.STRAPI_USER;

  return schemas
    .requiredString()
    .refine(
      (value) =>
        allowedRelations.includes(value) && !(isUserRelation && targetAttribute !== undefined),
      {
        error: `must be one of the following values: ${(isUserRelation
          ? STRAPI_USER_RELATIONS
          : allowedRelations
        ).join(', ')}`,
      }
    );
};

export const getRelationValidator = (
  attribute: Schema.Attribute.Relation,
  allowedRelations: ReadonlyArray<string>
) => {
  const contentTypesUIDs = Object.keys(strapi.contentTypes)
    .filter((key) => strapi.contentTypes[key as UID.ContentType].kind === typeKinds.COLLECTION_TYPE)
    .filter((key) => !key.startsWith(coreUids.PREFIX) || key === coreUids.STRAPI_USER)
    .concat(['__self__', '__contentType__']);

  const base = {
    type: oneOf(['relation']),
    relation: relationSchema(attribute, allowedRelations),
    configurable: z.boolean().nullish(),
    required: z.boolean().optional(),
    private: z.boolean().nullish(),
    pluginOptions: schemas.anyObject().optional(),
  };

  switch (attribute.relation) {
    case 'oneToOne':
    case 'oneToMany':
    case 'manyToOne':
    case 'manyToMany':
    case 'morphOne':
    case 'morphMany': {
      return z.looseObject({
        ...base,
        target: oneOf(contentTypesUIDs),
        targetAttribute: z.string().check(isValidName).nullish(),
      });
    }
    case 'morphToOne':
    case 'morphToMany':
    default: {
      return z.looseObject(base);
    }
  }
};
