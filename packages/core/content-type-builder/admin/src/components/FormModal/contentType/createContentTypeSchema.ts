import { translatedErrors as errorsTrads } from '@strapi/admin/strapi-admin';
import snakeCase from 'lodash/snakeCase';
import * as z from 'zod/v4';

import { getTrad } from '../../../utils/getTrad';
import { castBoolean, castString, isNotIn, requiredString } from '../attributes/validation/common';
import { createUid } from '../utils/createUid';

type CreateContentTypeSchemaParams = {
  usedContentTypeNames: Array<string>;
  reservedModels: Array<string>;
  singularNames: Array<string>;
  pluralNames: Array<string>;
  collectionNames: Array<string>;
};

export const createContentTypeSchema = ({
  usedContentTypeNames = [],
  reservedModels = [],
  singularNames = [],
  pluralNames = [],
  collectionNames = [],
}: CreateContentTypeSchemaParams) => {
  const reservedNameRule = isNotIn(reservedModels, getTrad('error.contentTypeName.reserved-name'));

  return z
    .looseObject({
      displayName: requiredString(
        z.refine<string>(
          (value) =>
            value === '' ||
            !usedContentTypeNames.some((name) => snakeCase(name) === snakeCase(createUid(value))),
          { error: errorsTrads.unique.id }
        ),
        reservedNameRule
      ),
      pluralName: requiredString(
        isNotIn(pluralNames, errorsTrads.unique.id),
        isNotIn(singularNames, getTrad('error.contentType.pluralName-equals-singularName')),
        reservedNameRule,
        isNotIn(collectionNames, getTrad('error.contentType.pluralName-equals-collectionName'))
      ),
      singularName: requiredString(
        isNotIn(singularNames, errorsTrads.unique.id),
        isNotIn(pluralNames, getTrad('error.contentType.singularName-equals-pluralName')),
        reservedNameRule
      ),
      draftAndPublish: castBoolean(z.boolean().optional()),
      kind: castString(z.enum(['singleType', 'collectionType']).optional()),
    })
    .superRefine(
      ({ singularName, pluralName }, ctx) => {
        if (!singularName || !pluralName || snakeCase(singularName) !== snakeCase(pluralName)) {
          return;
        }

        const isIn = (names: string[]) =>
          names.some((name) => snakeCase(name) === snakeCase(pluralName));

        // The modal shows the last error of a field, and these ones say more
        if (isIn(reservedModels)) {
          return;
        }

        if (!isIn(collectionNames)) {
          ctx.addIssue({
            code: 'custom',
            path: ['pluralName'],
            message: getTrad('error.contentType.pluralName-used'),
          });
        }

        ctx.addIssue({
          code: 'custom',
          path: ['singularName'],
          message: getTrad('error.contentType.singularName-used'),
        });
      },
      // Runs even when another field is invalid, so that all errors show at once
      { when: () => true }
    );
};
