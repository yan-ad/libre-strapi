import _ from 'lodash';
import { schemas, strings, validateSchemaSync, z } from '@strapi/utils';
import type { Schema } from '@strapi/types';

const LIFECYCLES = [
  'beforeCreate',
  'afterCreate',
  'beforeFindOne',
  'afterFindOne',
  'beforeFindMany',
  'afterFindMany',
  'beforeCount',
  'afterCount',
  'beforeCreateMany',
  'afterCreateMany',
  'beforeUpdate',
  'afterUpdate',
  'beforeUpdateMany',
  'afterUpdateMany',
  'beforeDelete',
  'afterDelete',
  'beforeDeleteMany',
  'afterDeleteMany',
] as const;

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

const { anyFunction, anyObject, requiredString, withPath } = schemas;

const lifecyclesShape = _.mapValues(_.keyBy(LIFECYCLES), () => anyFunction().nullish());

const kebabCaseString = () =>
  requiredString().refine((value) => value === '' || strings.isKebabCase(value), {
    error: withPath('is not in kebab case (an-example-of-kebab-case)'),
  });

const getEnumError = (attributes: Schema.ContentType['attributes']): string | undefined => {
  for (const attrName of Object.keys(attributes)) {
    const attr = attributes[attrName];

    if (attr.type === 'enumeration') {
      const regressedValues = attr.enum.map(strings.toRegressedEnumValue);

      // should match the GraphQL regex
      if (!regressedValues.every((value: string) => GRAPHQL_ENUM_REGEX.test(value))) {
        return `Invalid enumeration value. Values should have at least one alphabetical character preceding the first occurence of a number. Update your enumeration '${attrName}'.`;
      }

      // should not contain empty values
      if (regressedValues.some((value: string) => value === '')) {
        return `At least one value of the enumeration '${attrName}' appears to be empty. Only alphanumerical characters are taken into account.`;
      }

      // should not collide
      const duplicates = _.uniq(
        regressedValues.filter(
          (value: string, index: number, values: string[]) => values.indexOf(value) !== index
        )
      );

      if (duplicates.length) {
        return `Some enumeration values of the field '${attrName}' collide when normalized: ${duplicates.join(
          ', '
        )}. Please modify your enumeration.`;
      }
    }
  }

  return undefined;
};

const contentTypeSchemaValidator = z.looseObject({
  schema: z.looseObject({
    info: z.looseObject({
      displayName: requiredString(),
      singularName: kebabCaseString(),
      pluralName: kebabCaseString(),
    }),
    attributes: anyObject().superRefine((attributes, ctx) => {
      const message = getEnumError(attributes);

      if (message) {
        ctx.addIssue({ code: 'custom', message, input: attributes });
      }
    }),
  }),
  actions: anyObject()
    .refine((value) => Object.values(value).every(_.isFunction), {
      error: withPath('contains values that are not functions'),
    })
    .optional(),
  lifecycles: z.strictObject(lifecyclesShape).optional(),
});

const validateContentTypeDefinition = validateSchemaSync(contentTypeSchemaValidator);

export { validateContentTypeDefinition };
