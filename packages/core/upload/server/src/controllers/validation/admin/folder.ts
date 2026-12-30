import { schemas, validateSchema, z } from '@strapi/utils';
import { getService } from '../../../utils';
import { FOLDER_MODEL_UID } from '../../../constants';
import { folderExists } from './utils';
import { isFolderOrChild } from '../../utils/folders';

const NO_SLASH_REGEX = /^[^/]+$/;
const NO_SPACES_AROUND = /^(?! ).+(?<! )$/;

type FolderBody = { name?: string; parent?: string | number | null };

const isNameUniqueInFolder = async ({ name, parent }: FolderBody, id?: number) => {
  const { exists } = getService('folder');
  const filters: Record<string, unknown> = { name, parent: parent || null };
  if (id) {
    filters.id = { $ne: id };

    if (name === undefined) {
      const existingFolder = await strapi.db.query(FOLDER_MODEL_UID).findOne({ where: { id } });
      filters.name = existingFolder?.name;
    }
  }

  const doesExist = await exists(filters);
  return !doesExist;
};

/**
 * A folder that moves without a new name can still clash with a name in its new parent, so this
 * check is on the body: it also runs when `name` is missing.
 */
const checkUniqueName = (id?: number) => async (body: FolderBody, ctx: z.RefinementCtx) => {
  if (!(await isNameUniqueInFolder(body, id))) {
    ctx.addIssue({
      code: 'custom',
      path: ['name'],
      message: 'A folder with this name already exists',
      input: body.name,
    });
  }
};

const whenNameIsTextOrMissing = {
  when: ({ value }: z.core.ParsePayload) => {
    if (typeof value !== 'object' || value === null) {
      return false;
    }

    const { name } = value as FolderBody;

    return name === undefined || typeof name === 'string';
  },
};

const nameSchema = z
  .string()
  .min(1)
  .regex(NO_SLASH_REGEX, { error: 'name cannot contain slashes' })
  .regex(NO_SPACES_AROUND, { error: 'name cannot start or end with a whitespace' });

const parentSchema = schemas
  .strapiID()
  .refine(folderExists, { error: 'parent folder does not exist' });

const validateCreateFolderSchema = z
  .strictObject({
    name: nameSchema.min(1, { error: schemas.withPath('is a required field') }),
    parent: parentSchema.nullish(),
  })
  .superRefine(checkUniqueName(), whenNameIsTextOrMissing);

const validateUpdateFolderSchema = (id: number) =>
  z
    .strictObject({
      name: nameSchema.optional(),
      parent: parentSchema
        .refine(
          async (parent) => {
            const destinationFolder = await strapi.db.query(FOLDER_MODEL_UID).findOne({
              select: ['path'],
              where: { id: parent },
            });

            const currentFolder = await strapi.db.query(FOLDER_MODEL_UID).findOne({
              select: ['path'],
              where: { id },
            });

            if (!destinationFolder || !currentFolder) return true;

            return !isFolderOrChild(destinationFolder, currentFolder);
          },
          { error: 'folder cannot be moved inside itself' }
        )
        .nullish(),
    })
    .superRefine(checkUniqueName(id), whenNameIsTextOrMissing);

export const validateCreateFolder = validateSchema(validateCreateFolderSchema);
export const validateUpdateFolder = (id: number) => validateSchema(validateUpdateFolderSchema(id));
