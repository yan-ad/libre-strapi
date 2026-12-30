import _ from 'lodash';
import { schemas, z } from '@strapi/utils';

import type { Schema, Struct } from '@strapi/types';

import { modelTypes, VALID_UID_TARGETS } from '../../services/constants';
import {
  validators,
  areEnumValuesUnique,
  isValidDefaultJSON,
  isValidName,
  isValidEnum,
  isValidRegExpPattern,
  oneOf,
  UID_REGEX,
} from './common';

export type GetTypeValidatorOptions = {
  types: ReadonlyArray<string>;
  attributes?: Struct.SchemaAttributes;
  modelType?: (typeof modelTypes)[keyof typeof modelTypes];
};

const optionalNumber = () => z.number().optional();
const optionalString = () => z.string().optional();
const optionalInteger = () =>
  z
    .number()
    .refine(Number.isInteger, { error: schemas.withPath('must be an integer') })
    .optional();
const optionalBigInteger = () => z.string().regex(/^\d*$/).nullish();
const optionalRegex = () => z.string().check(isValidRegExpPattern).optional();

const maxLengthUpTo = (limit: number, minLength: unknown) =>
  validators.maxLength
    .max(limit)
    .refine((value) => !(minLength !== undefined && value < (minLength as number)), {
      error: 'maxLength must be greater or equal to minLength',
    })
    .optional();

const uidDefault = ({ targetField, regex }: { targetField?: unknown; regex?: string }) => {
  const error = schemas.withPath(`must match the custom regex or the default one "${UID_REGEX}"`);

  const schema = z
    .string({ error: (issue) => (issue.input === undefined ? error(issue) : undefined) })
    .refine(() => _.isNil(targetField), {
      error: 'cannot define a default UID if the targetField is set',
    })
    .refine((value) => value === '' || (regex ? new RegExp(regex) : UID_REGEX).test(value), {
      error,
    });

  // A custom regex makes the default value required
  return regex ? schema : schema.optional();
};

/** Builds the schema of one attribute. Rules between its properties read them from `attribute`. */
export const getTypeValidator = (
  attribute: Schema.Attribute.AnyAttribute,
  { types, modelType, attributes }: GetTypeValidatorOptions
) => {
  return z.looseObject({
    type: oneOf(types),
    configurable: z.boolean().nullish(),
    private: z.boolean().nullish(),
    pluginOptions: schemas.anyObject().optional(),
    ...getTypeShape(attribute, { modelType, attributes }),
  });
};

const getTypeShape = (
  attribute: Schema.Attribute.AnyAttribute,
  { attributes }: Pick<GetTypeValidatorOptions, 'attributes' | 'modelType'>
): z.ZodRawShape => {
  switch (attribute.type) {
    /**
     * complex types
     */

    case 'media': {
      return {
        multiple: z.boolean().optional(),
        required: validators.required,
        allowedTypes: z
          .array(oneOf(['images', 'videos', 'files', 'audios']))
          .min(1)
          .optional(),
      };
    }

    case 'uid': {
      return {
        required: validators.required,
        targetField: oneOf(
          Object.keys(attributes!).filter((key) =>
            (VALID_UID_TARGETS as ReadonlyArray<string>).includes(attributes![key]?.type)
          ),
          z.string().nullable()
        ).optional(),
        default: uidDefault(attribute),
        minLength: validators.minLength,
        maxLength: maxLengthUpTo(256, attribute.minLength),
        options: z
          .looseObject({
            separator: z.string().optional(),
            lowercase: z.boolean().optional(),
            decamelize: z.boolean().optional(),
            customReplacements: z.array(z.array(z.string()).min(2).max(2)).optional(),
            preserveLeadingUnderscore: z.boolean().optional(),
          })
          .optional(),
        regex: optionalRegex(),
      };
    }

    /**
     * scalar types
     */
    case 'string': {
      return {
        default: optionalString(),
        required: validators.required,
        unique: validators.unique,
        minLength: validators.minLength,
        maxLength: maxLengthUpTo(255, attribute.minLength),
        regex: optionalRegex(),
      };
    }
    case 'text': {
      return {
        default: optionalString(),
        required: validators.required,
        unique: validators.unique,
        minLength: validators.minLength,
        maxLength: validators.maxLength.optional(),
        regex: optionalRegex(),
      };
    }
    case 'richtext': {
      return {
        default: optionalString(),
        required: validators.required,
        minLength: validators.minLength,
        maxLength: validators.maxLength.optional(),
      };
    }
    case 'blocks': {
      return {
        required: validators.required,
      };
    }
    case 'json': {
      return {
        default: z.any().check(isValidDefaultJSON).optional(),
        required: validators.required,
      };
    }
    case 'enumeration': {
      return {
        enum: z
          .array(schemas.requiredString().check(isValidEnum))
          .min(1)
          .check(areEnumValuesUnique),
        // A missing or invalid `enum` is reported by its own rule above
        default: Array.isArray(attribute.enum)
          ? oneOf(attribute.enum).optional()
          : optionalString(),
        enumName: z.string().check(isValidName).optional(),
        required: validators.required,
      };
    }
    case 'password': {
      return {
        required: validators.required,
        minLength: validators.minLength,
        maxLength: validators.maxLength.optional(),
      };
    }
    case 'email': {
      return {
        default: schemas.email().optional(),
        required: validators.required,
        unique: validators.unique,
        minLength: validators.minLength,
        maxLength: validators.maxLength.optional(),
      };
    }
    case 'integer': {
      return {
        default: optionalInteger(),
        required: validators.required,
        unique: validators.unique,
        min: optionalInteger(),
        max: optionalInteger(),
      };
    }
    case 'biginteger': {
      return {
        default: optionalBigInteger(),
        required: validators.required,
        unique: validators.unique,
        min: optionalBigInteger(),
        max: optionalBigInteger(),
      };
    }
    case 'float': {
      return {
        default: optionalNumber(),
        required: validators.required,
        unique: validators.unique,
        min: optionalNumber(),
        max: optionalNumber(),
      };
    }
    case 'decimal': {
      return {
        default: optionalNumber(),
        required: validators.required,
        unique: validators.unique,
        min: optionalNumber(),
        max: optionalNumber(),
      };
    }
    case 'time':
    case 'datetime':
    case 'date': {
      return {
        default: optionalString(),
        required: validators.required,
        unique: validators.unique,
      };
    }
    case 'boolean': {
      return {
        default: z.boolean().nullish(),
        required: validators.required,
      };
    }

    case 'component': {
      return {
        required: validators.required,
        repeatable: z.boolean().optional(),
        // TODO: Add correct server validation for nested components
        component: schemas.requiredString(),
        min: optionalNumber(),
        max: optionalNumber(),
      };
    }

    case 'dynamiczone': {
      return {
        required: validators.required,
        components: z
          .array(schemas.requiredString(), {
            error: (issue) =>
              issue.input === undefined ? schemas.withPath('must be an array')(issue) : undefined,
          })
          .min(1),
        min: optionalNumber(),
        max: optionalNumber(),
      };
    }

    default: {
      return {};
    }
  }
};
