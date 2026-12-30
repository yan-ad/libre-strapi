import { isEmail, translatedErrors as errorsTrads } from '@strapi/admin/strapi-admin';
import uniq from 'lodash/uniq';
import * as z from 'zod/v4';

import { getRelationType } from '../../../utils/getRelationType';
import { getTrad } from '../../../utils/getTrad';
import { toGraphQLEnumName, toRegressedEnumValue } from '../../../utils/toRegressedEnumValue';

import {
  castBoolean,
  castString,
  createStringShape,
  createTextShape,
  isBigInteger,
  isMinNotAboveMax,
  isNameAllowed,
  NAME_REGEX,
  requiredString,
  validators,
  withPath,
} from './validation/common';

import type { Schema } from '@strapi/types';

export const attributeTypes = {
  date(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
    };

    return z.looseObject(shape);
  },
  datetime(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
    };

    return z.looseObject(shape);
  },
  time(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
    };

    return z.looseObject(shape);
  },
  default(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
    };

    return z.looseObject(shape);
  },
  biginteger(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: isBigInteger(),
      unique: validators.unique(),
      required: validators.required(),
      max: isBigInteger(errorsTrads.regex.id),
      min: isBigInteger(errorsTrads.regex.id),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('min', 'max', { skipZeroMin: true }));
  },
  boolean(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      default: castBoolean(z.boolean().nullish()),
      required: validators.required(),
      unique: validators.unique(),
    };

    return z.looseObject(shape);
  },
  component(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      required: validators.required(),
      max: validators.max(),
      min: validators.min(),
      component: requiredString(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax());
  },
  decimal(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: validators.number(),
      required: validators.required(),
      max: validators.number(),
      min: validators.number(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('min', 'max', { skipZeroMin: true }));
  },
  dynamiczone(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      required: validators.required(),
      max: validators.max(),
      min: validators.min(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax());
  },
  email(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: castString(
        z
          .string()
          .refine(isEmail, { error: withPath('must be a valid email') })
          .nullish()
      ),
      unique: validators.unique(),
      required: validators.required(),
      maxLength: validators.maxLength(),
      minLength: validators.minLength(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
  enumeration(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    /**
     * For enumerations the least common denomiator is GraphQL, where
     * values needs to match the secure name regex:
     * GraphQL Spec https://spec.graphql.org/June2018/#sec-Names
     *
     * Therefore we need to make sure our users only use values, which
     * can be returned by GraphQL, by checking the regressed values
     * agains the GraphQL regex.
     *
     * TODO V5: check if we can avoid this coupling by moving this logic
     * into the GraphQL plugin.
     */
    const GRAPHQL_ENUM_REGEX = /^[_A-Za-z][_0-9A-Za-z]*$/;

    const shape = {
      name: validators.name(usedAttributeNames, reservedNames, GRAPHQL_ENUM_REGEX),
      type: validators.type(),
      default: validators.default(),
      unique: validators.unique(),
      required: validators.required(),
      enum: z
        .array(castString(z.string().optional()), { error: getTrad('error.validation.enum-regex') })
        /**
         * CTB renders field errors as `formatMessage({ id: error })` with no values, so the
         * message must not interpolate anything — the generic `errorsTrads.min` id would leak
         * its `{min}` placeholder. See strapi/strapi#19030.
         */
        .min(1, { error: getTrad('error.validation.enum-empty') })
        .refine(
          (values) => {
            const names = values.map(toGraphQLEnumName);

            return uniq(names).length === names.length;
          },
          { error: getTrad('error.validation.enum-duplicate') }
        )
        .refine((values) => !values.map(toRegressedEnumValue).includes(''), {
          error: getTrad('error.validation.enum-empty-string'),
        })
        .refine(
          (values) =>
            values.map(toRegressedEnumValue).every((value) => GRAPHQL_ENUM_REGEX.test(value)),
          { error: getTrad('error.validation.enum-regex') }
        ),
      enumName: validators.default(),
    };

    return z.looseObject(shape);
  },
  float(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      required: validators.required(),
      default: validators.number(),
      max: validators.number(),
      min: validators.number(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('min', 'max', { skipZeroMin: true }));
  },
  integer(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: validators.integer(),
      unique: validators.unique(),
      required: validators.required(),
      max: validators.max(),
      min: validators.min(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax());
  },
  json(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      required: validators.required(),
      unique: validators.unique(),
    };

    return z.looseObject(shape);
  },
  media(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      multiple: castBoolean(z.boolean().optional()),
      required: validators.required(),
      allowedTypes: z
        .array(z.enum(['images', 'videos', 'files', 'audios']))
        .min(1, { error: withPath('field must have at least 1 items') })
        .nullish(),
    };

    return z.looseObject(shape);
  },
  password(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: validators.default(),
      unique: validators.unique(),
      required: validators.required(),
      maxLength: validators.maxLength(),
      minLength: validators.minLength(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
  relation(
    usedAttributeNames: Array<string>,
    reservedNames: Array<string>,
    alreadyTakenTargetAttributes: Array<{ name: string }>,
    {
      initialData,
      modifiedData,
    }: {
      initialData: { targetAttribute?: string };
      modifiedData: {
        name?: string;
        relation?: Schema.Attribute.RelationKind.WithTarget;
        targetAttribute?: string;
      };
    }
  ) {
    const relationType = getRelationType(modifiedData.relation!, modifiedData.targetAttribute);
    const hasTargetAttribute = relationType !== 'oneWay' && relationType !== 'manyWay';
    const takenTargetAttributes = new Set(
      [...alreadyTakenTargetAttributes.map(({ name }) => name), modifiedData.name].filter(
        (name) => name !== initialData.targetAttribute
      )
    );

    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      target: requiredString(),
      relation: requiredString(),
      type: requiredString(),
      required: validators.required(),
      targetAttribute: hasTargetAttribute
        ? requiredString(
            isNameAllowed(reservedNames),
            z.regex(NAME_REGEX, { error: errorsTrads.regex.id }),
            z.refine<string>((value) => !takenTargetAttributes.has(value), {
              error: getTrad('error.validation.relation.targetAttribute-taken'),
            })
          )
        : validators.default(),
    };

    return z.looseObject(shape);
  },
  richtext(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: validators.default(),
      unique: validators.unique(),
      required: validators.required(),
      maxLength: validators.maxLength(),
      minLength: validators.minLength(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
  blocks(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = {
      name: validators.name(usedAttributeNames, reservedNames),
      type: validators.type(),
      default: validators.default(),
      unique: validators.unique(),
      required: validators.required(),
      maxLength: validators.maxLength(),
      minLength: validators.minLength(),
    };

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
  string(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = createStringShape(usedAttributeNames, reservedNames);

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
  text(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = createTextShape(usedAttributeNames, reservedNames);

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
  uid(usedAttributeNames: Array<string>, reservedNames: Array<string>) {
    const shape = createTextShape(usedAttributeNames, reservedNames);

    return z.looseObject(shape).check(isMinNotAboveMax('minLength', 'maxLength'));
  },
};
