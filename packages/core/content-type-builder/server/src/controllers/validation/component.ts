import _ from 'lodash';
import { validateSchema, z } from '@strapi/utils';

import type { ComponentToCreate } from '../../services/components';
import { modelTypes, DEFAULT_TYPES } from '../../services/constants';
import { isValidCategoryName, isValidIcon } from './common';
import { createSchema } from './model-schema';
import { removeEmptyDefaults } from './data-transform';

export const VALID_RELATIONS = ['oneToOne', 'oneToMany'];
export const VALID_TYPES = [...DEFAULT_TYPES, 'component', 'customField'];

const requiredWith = (message: string) => ({
  error: ({ input }: { input?: unknown }) => (input === undefined ? message : undefined),
});

export const componentSchema = createSchema(VALID_TYPES, VALID_RELATIONS, {
  modelType: modelTypes.COMPONENT,
}).extend({
  displayName: z.string(requiredWith('displayName.required')).min(1).min(1, 'displayName.required'),
  icon: z.string().check(isValidIcon).nullish(),
  category: z
    .string({
      error: ({ input }) => (_.isNil(input) === true ? 'category.required' : undefined),
    })
    .check(isValidCategoryName)
    .min(1, 'category.required'),
});

export const nestedComponentSchema = z
  .array(
    componentSchema
      .extend({
        uid: z.string().optional(),
        tmpUID: z.string().optional(),
      })
      .refine((component) => _.has(component, 'uid') !== _.has(component, 'tmpUID'), {
        error: 'Component must have a uid or a tmpUID',
        // Runs even when a field of the component is invalid
        when: ({ value }) => _.isPlainObject(value),
      })
  )
  .optional();

const componentInputSchema = z.strictObject({
  component: componentSchema,
  components: nestedComponentSchema,
});

/** Resolves with the input itself: parsing copies it, with its keys in another order. */
export const validateComponentInput = async <TInput>(data: TInput): Promise<TInput> => {
  await validateSchema(componentInputSchema)(data);

  return data;
};

export const validateUpdateComponentInput = (data: Partial<ComponentToCreate>) => {
  if (_.has(data, 'component') && data.component) {
    removeEmptyDefaults(data.component);
  }

  if (_.has(data, 'components') && Array.isArray(data.components)) {
    data.components.forEach((data) => {
      if (_.has(data, 'uid')) {
        removeEmptyDefaults(data);
      }
    });
  }

  return validateComponentInput(data);
};
