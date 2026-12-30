import { resolve } from 'path';
import { statSync, existsSync } from 'fs';
import { errors, importDefault, schemas, validateSchemaSync, z } from '@strapi/utils';

import type { Core } from '@strapi/types';

const srcSchema = z.strictObject({
  bootstrap: schemas.anyFunction().optional(),
  register: schemas.anyFunction().optional(),
  destroy: schemas.anyFunction().optional(),
});

const validateSrcIndex = validateSchemaSync(srcSchema);

export default (strapi: Core.Strapi) => {
  if (!existsSync(strapi.dirs.dist.src)) {
    return;
  }

  const pathToSrcIndex = resolve(strapi.dirs.dist.src, 'index.js');
  if (!existsSync(pathToSrcIndex) || statSync(pathToSrcIndex).isDirectory()) {
    return {};
  }

  const srcIndex = importDefault(pathToSrcIndex);

  try {
    validateSrcIndex(srcIndex);
  } catch (e) {
    if (e instanceof errors.ValidationError) {
      strapi.stopWithError({ message: `Invalid file \`./src/index.js\`: ${e.message}` });
    }

    throw e;
  }

  strapi.app = srcIndex;
};
