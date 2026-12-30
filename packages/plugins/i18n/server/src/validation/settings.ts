import { validateSchema, z } from '@strapi/utils';

const settingsSchema = z.looseObject({
  aiLocalizations: z.boolean().optional(),
});

export default validateSchema(settingsSchema);

export type Settings = z.infer<typeof settingsSchema>;
