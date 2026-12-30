import { validateSchema, z } from '@strapi/utils';
import { isValidCategoryName } from './common';

const componentCategorySchema = z.strictObject({
  name: z
    .string({ error: ({ input }) => (input === undefined ? 'name.required' : undefined) })
    .min(3)
    .check(isValidCategoryName)
    .min(1, 'name.required'),
});

export default validateSchema(componentCategorySchema);
