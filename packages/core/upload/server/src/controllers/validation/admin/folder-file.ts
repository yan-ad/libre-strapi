import { isEmpty, intersection, uniq } from 'lodash';
import { schemas, validateSchema, z } from '@strapi/utils';
import { FOLDER_MODEL_UID } from '../../../constants';
import { folderExists } from './utils';
import { isFolderOrChild } from '../../utils/folders';

import type { Folder } from '../../../types';

const idsSchema = z.array(schemas.strapiID()).optional();

const validateDeleteManyFoldersFilesSchema = z.strictObject({
  fileIds: idsSchema,
  folderIds: idsSchema,
});

const validateStructureMoveManyFoldersFilesSchema = z.strictObject({
  destinationFolderId: schemas.dynamic((value) =>
    value === undefined
      ? schemas.anyInput().refine(() => false, { error: schemas.withPath('must be defined') })
      : schemas
          .strapiID()
          .refine(folderExists, { error: 'destination folder does not exist' })
          .nullable()
  ),
  fileIds: idsSchema,
  folderIds: idsSchema,
});

const validateDuplicatesMoveManyFoldersFilesSchema = schemas
  .anyObject()
  .superRefine(async (value, ctx) => {
    const { folderIds, destinationFolderId } = value;
    if (isEmpty(folderIds)) return;

    const folders = await strapi.db.query(FOLDER_MODEL_UID).findMany({
      select: ['name'],
      where: { id: { $in: folderIds } },
    });

    const existingFolders = await strapi.db.query(FOLDER_MODEL_UID).findMany({
      select: ['name'],
      where: { parent: { id: destinationFolderId } },
    });

    const movedNames = folders.map((folder) => folder.name);
    // The moved folders all end up side by side, so they cannot share a name either
    const namesSharedByMovedFolders = movedNames.filter(
      (name, index) => movedNames.indexOf(name) !== index
    );
    const duplicatedNames = uniq([
      ...intersection(
        existingFolders.map((folder) => folder.name),
        movedNames
      ),
      ...namesSharedByMovedFolders,
    ]);
    if (duplicatedNames.length > 0) {
      ctx.addIssue({
        code: 'custom',
        message: `some folders already exists: ${duplicatedNames.join(', ')}`,
        input: value,
      });
    }
  });

const validateMoveFoldersNotInsideThemselvesSchema = schemas
  .anyObject()
  .superRefine(async (value, ctx) => {
    const { folderIds, destinationFolderId } = value;
    if (destinationFolderId === null || isEmpty(folderIds)) return;

    const destinationFolder = await strapi.db.query(FOLDER_MODEL_UID).findOne({
      select: ['path'],
      where: { id: destinationFolderId },
    });

    // The destination existed when `folder-exists` checked it, but it can be deleted (e.g. by
    // another admin) since then.
    if (destinationFolder === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'destination folder does not exist',
        input: value,
      });
      return;
    }

    const folders: Folder[] = await strapi.db.query(FOLDER_MODEL_UID).findMany({
      select: ['name', 'path'],
      where: { id: { $in: folderIds } },
    });

    const unmovableFoldersNames = folders
      .filter((folder) => isFolderOrChild(destinationFolder, folder))
      .map((f) => f.name);

    if (unmovableFoldersNames.length > 0) {
      ctx.addIssue({
        code: 'custom',
        input: value,
        message: `folders cannot be moved inside themselves or one of its children: ${unmovableFoldersNames.join(
          ', '
        )}`,
      });
    }
  });

export const validateDeleteManyFoldersFiles = validateSchema(validateDeleteManyFoldersFilesSchema);

export async function validateMoveManyFoldersFiles(body: unknown) {
  await validateSchema(validateStructureMoveManyFoldersFilesSchema)(body);
  await validateSchema(validateDuplicatesMoveManyFoldersFilesSchema)(body);
  await validateSchema(validateMoveFoldersNotInsideThemselvesSchema)(body);
}
