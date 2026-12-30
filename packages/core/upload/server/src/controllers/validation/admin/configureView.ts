import { schemas, validateSchema, z } from '@strapi/utils';
import { ALLOWED_SORT_STRINGS } from '../../../constants';

const configSchema = z.looseObject({
  pageSize: z.number(),
  sort: z
    .enum(ALLOWED_SORT_STRINGS, {
      error: schemas.withPath(
        `must be one of the following values: ${ALLOWED_SORT_STRINGS.join(', ')}`
      ),
    })
    .optional(),
});

export const validateViewConfiguration = validateSchema(configSchema);

export type ViewConfiguration = z.infer<typeof configSchema>;
