import { translatedErrors as errorsTrads } from '@strapi/admin/strapi-admin';
import snakeCase from 'lodash/snakeCase';
import * as z from 'zod/v4';

import { getTrad } from '../../../utils/getTrad';
import { castString, isNotIn, requiredString } from '../attributes/validation/common';
import { createComponentUid } from '../utils/createUid';

const CATEGORY_NAME_REGEX = /^[A-Za-z][-_0-9A-Za-z]*$/;

export const createComponentSchema = (
  usedComponentNames: Array<string>,
  reservedNames: Array<string>,
  category: string,
  takenCollectionNames: Array<string>,
  currentCollectionName: string
) => {
  const isNameFree = (value: string) => {
    const uid = snakeCase(createComponentUid(value, category));
    const collectionName = snakeCase(currentCollectionName);

    return (
      usedComponentNames.every((name) => snakeCase(name) !== uid) &&
      takenCollectionNames.every((name) => snakeCase(name) !== collectionName)
    );
  };

  return z.looseObject({
    displayName: requiredString(
      z.refine<string>((value) => value === '' || isNameFree(value), {
        error: errorsTrads.unique.id,
      }),
      isNotIn(reservedNames, getTrad('error.contentTypeName.reserved-name'))
    ),
    category: requiredString(
      z.regex(CATEGORY_NAME_REGEX, { error: getTrad('error.category.format') })
    ),
    icon: castString(z.string().optional()),
  });
};
