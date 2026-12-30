import { schemas, validateSchema, z } from '@strapi/utils';

import { AI_METADATA_MAX_FILES } from '../../../constants';

const validateGenerateAIMetadataSchema = z.strictObject({
  fileIds: z
    .array(schemas.strapiID())
    .min(1)
    .max(AI_METADATA_MAX_FILES, {
      error: `You can generate metadata for up to ${AI_METADATA_MAX_FILES} assets at a time. Select fewer assets and try again.`,
    }),
});

export const validateGenerateAIMetadataBody = validateSchema(validateGenerateAIMetadataSchema);
