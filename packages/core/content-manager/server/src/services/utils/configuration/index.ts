import { validateSchema } from '@strapi/utils';

import { createModelConfigurationSchema } from '../../../controllers/validation';
import { createDefaultSettings, syncSettings } from './settings';
import { createDefaultMetadatas, syncMetadatas } from './metadatas';
import { createDefaultLayouts, syncLayouts } from './layouts';

async function validateCustomConfig(schema: any) {
  try {
    await validateSchema(createModelConfigurationSchema(schema, { isConfigFile: true }))(
      schema.config
    );
  } catch (error: any) {
    const message = error.details?.errors?.[0]?.message ?? error.message;

    throw new Error(
      `Invalid Model configuration for model ${schema.uid}. Verify your {{ modelName }}.config.js(on) file:\n  - ${message}\n`
    );
  }
}

async function createDefaultConfiguration(schema: any) {
  await validateCustomConfig(schema);

  return {
    settings: await createDefaultSettings(schema),
    metadatas: await createDefaultMetadatas(schema),
    layouts: await createDefaultLayouts(schema),
  };
}

async function syncConfiguration(conf: any, schema: any) {
  await validateCustomConfig(schema);

  return {
    settings: await syncSettings(conf, schema),
    layouts: await syncLayouts(conf, schema),
    metadatas: await syncMetadatas(conf, schema),
  };
}

export { createDefaultConfiguration, syncConfiguration };
