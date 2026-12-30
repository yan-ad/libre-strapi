import { schemas, validateSchema, z } from '@strapi/utils';
import { getService } from '../../../utils';
import { FILE_MODEL_UID } from '../../../constants';
import { isIntegerId } from '../../../utils/integer-id';
import { castFileInfoShape, fileInfoShape, toFileInfo } from '../file-info';
import { cast, toArray } from '../cast';

const folderSchema = schemas
  .strapiID()
  .refine((folderId) => getService('folder').exists({ id: folderId }), {
    error: 'the folder does not exist',
  })
  .nullish();

const castFileInfoSchema = cast(toFileInfo, 'object', (error) =>
  z.looseObject({ ...castFileInfoShape, folder: folderSchema }, { error })
);

const uploadSchema = z.looseObject({
  fileInfo: castFileInfoSchema,
});

const multiUploadSchema = z.looseObject({
  fileInfo: cast(toArray, 'array', (error) => z.array(castFileInfoSchema, { error }).optional()),
});

const validateUploadBody = (data: unknown = {}, isMulti = false) =>
  isMulti ? validateSchema(multiUploadSchema)(data) : validateSchema(uploadSchema)(data);

const copyOfSchema = schemas
  .strapiID()
  .refine(
    async (fileId) => {
      // Postgres refuses a query on an id that is not an integer
      if (!isIntegerId(fileId)) {
        return false;
      }

      const count = await strapi.db.query(FILE_MODEL_UID).count({ where: { id: fileId } });

      return count > 0;
    },
    // A code the admin translates, as for `FileTooBig`
    { error: 'FileToCopyNotFound' }
  )
  .nullish();

const uploadFileSchema = z.looseObject({
  fileInfo: cast(toFileInfo, 'object', (error) =>
    z.looseObject({ ...castFileInfoShape, folder: folderSchema, copyOf: copyOfSchema }, { error })
  ),
});

const validateUploadFileBody = (data: unknown = {}) => validateSchema(uploadFileSchema)(data);

export { validateUploadBody, validateUploadFileBody };

export type UploadBody = z.infer<typeof uploadSchema> | z.infer<typeof multiUploadSchema>;

const bulkUpdatesSchema = z.looseObject({
  updates: z
    .array(
      z.looseObject({
        id: z.number(),
        fileInfo: z.looseObject({ ...fileInfoShape, folder: folderSchema }),
      })
    )
    .min(1),
});

export const validateBulkUpdateBody = validateSchema(bulkUpdatesSchema);
