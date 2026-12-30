import { validateSchema, z } from '@strapi/utils';

export const settingsSchema = z.looseObject({
  sizeOptimization: z.boolean(),
  responsiveDimensions: z.boolean(),
  autoOrientation: z.boolean().default(false),
  aiMetadata: z.boolean().default(true),
});

export default validateSchema(settingsSchema);

export type Settings = z.infer<typeof settingsSchema>;
