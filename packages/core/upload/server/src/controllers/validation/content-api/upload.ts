import { validateSchema, z } from '@strapi/utils';

import { cast, toArray, toNumber } from '../cast';
import { castFileInfoShape, toFileInfo } from '../file-info';

// Drops the keys it does not know
const fileInfoSchema = cast(toFileInfo, 'object', (error) =>
  z.object(castFileInfoShape, { error })
);

const uploadSchema = z.looseObject({
  fileInfo: fileInfoSchema,
});

const multiUploadSchema = z.looseObject({
  fileInfo: cast(toArray, 'array', (error) => z.array(fileInfoSchema, { error }).optional()),
});

/**
 * Target folder id for new uploads (POST /api/upload without ?id=).
 * Multipart fields arrive as strings, so the string "null" means the root folder.
 * Only used when creating files: replace and file info updates do not accept a folder.
 */

const folderErrorMessage = 'folder must be a folder id or null';
const uploadFolderSchema = cast(
  (value) => {
    if (value === null || value === 'null') {
      return null;
    }

    // A one-element array would be cast to its element
    return Array.isArray(value) ? NaN : toNumber(value);
  },
  'number',
  () =>
    z
      .number({ error: folderErrorMessage })
      .refine((value) => Number.isInteger(value) && value > 0, { error: folderErrorMessage })
      .nullish()
);

const uploadFilesSchema = uploadSchema.extend({ folder: uploadFolderSchema });

const multiUploadFilesSchema = multiUploadSchema.extend({ folder: uploadFolderSchema });

const validateUploadBody = (data: unknown = {}, isMulti = false) =>
  isMulti ? validateSchema(multiUploadSchema)(data) : validateSchema(uploadSchema)(data);

const validateUploadFilesBody = (data: unknown = {}, isMulti = false) =>
  isMulti ? validateSchema(multiUploadFilesSchema)(data) : validateSchema(uploadFilesSchema)(data);

export { validateUploadBody, validateUploadFilesBody };

export type UploadBody = z.infer<typeof uploadSchema> | z.infer<typeof multiUploadSchema>;
