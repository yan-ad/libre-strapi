import { z, schemas } from '@strapi/utils';
import { getService } from '../../utils';
import { isListable, hasEditableAttribute } from '../../services/utils/configuration/attributes';
import { isValidDefaultSort } from '../../services/utils/configuration/settings';

interface Options {
  /**
   * The configuration comes from the files of the project, not from a request. These files are
   * checked less strictly: simple values are cast, a part can be missing, and unknown keys are
   * dropped.
   */
  isConfigFile?: boolean;
}

const castString = (value: unknown) =>
  ['number', 'boolean', 'bigint'].includes(typeof value) ? String(value) : value;

const castNumber = (value: unknown) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

const castBoolean = (value: unknown) => {
  if (/^(true|1)$/i.test(String(value))) {
    return true;
  }

  return /^(false|0)$/i.test(String(value)) ? false : value;
};

/** The builders of the types that a configuration file writes differently. */
const createTypes = ({ isConfigFile = false }: Options) => {
  const withCast = (cast: (value: unknown) => unknown, schema: z.ZodType): z.ZodType =>
    isConfigFile ? z.preprocess(cast, schema) : schema;

  return {
    isConfigFile,
    string: (schema: z.ZodType = z.string()) => withCast(castString, schema),
    number: (schema: z.ZodType = z.number()) => withCast(castNumber, schema),
    boolean: (schema: z.ZodType = z.boolean()) => withCast(castBoolean, schema),
    object: (shape: Record<string, z.ZodType>) =>
      isConfigFile ? z.object(shape) : z.strictObject(shape),
  };
};

type Types = ReturnType<typeof createTypes>;

const isInteger = (schema: z.ZodNumber) =>
  schema.refine(Number.isInteger, { error: schemas.withPath('must be an integer') });

const getListableAttributes = (schema: any) =>
  Object.keys(schema.attributes).filter((key) => isListable(schema, key));

/**
 * Creates the validation schema for content-type configurations
 */
export default (schema: any, options: Options = {}): z.ZodType<any> => {
  const types = createTypes(options);

  const root = types.object({
    settings: createSettingsSchema(schema, types).nullish(),
    metadatas: createMetadasSchema(schema, types).nullish(),
    layouts: createLayoutsSchema(schema, types).nullish(),
    options: schemas.anyObject().optional(),
  });

  return options.isConfigFile ? root.optional() : root;
};

const createSettingsSchema = (schema: any, types: Types) =>
  types.object({
    bulkable: types.boolean(),
    filterable: types.boolean(),
    pageSize: types.number(isInteger(z.number()).min(10).max(100)),
    searchable: types.boolean(),
    // should be reset when the type changes
    mainField: types.string(z.enum([...getListableAttributes(schema), 'id']).optional()),
    // should be reset when the type changes
    defaultSortBy: types.string(
      z
        .string()
        .refine((value) => isValidDefaultSort(schema, value), {
          error: schemas.withPath('is not a valid sort attribute'),
        })
        .optional()
    ),
    defaultSortOrder: types.string(z.enum(['ASC', 'DESC']).optional()),
    relationOpenMode: types.string(z.enum(['modal', 'page', 'newTab']).optional()),
    customOrder: types.boolean(z.boolean().nullish()),
  });

const createMetadasSchema = (schema: any, types: Types) => {
  const createMainFieldSchema = (key: string) =>
    schemas.dynamic((value) => {
      const targetSchema =
        value && getService('content-types').findContentType(schema.attributes[key].targetModel);

      return types.string(
        targetSchema
          ? z.enum([...getListableAttributes(targetSchema), 'id'])
          : z.string().optional()
      );
    });

  // A file can leave out `edit` or `list`
  const part = (shape: Record<string, z.ZodType>) =>
    types.isConfigFile ? types.object(shape).optional() : types.object(shape);

  const shape = Object.keys(schema.attributes).reduce<Record<string, z.ZodType>>((acc, key) => {
    acc[key] = types
      .object({
        edit: part({
          label: types.string(z.string().optional()),
          description: types.string(z.string().nullish()),
          placeholder: types.string(z.string().nullish()),
          editable: types.boolean(z.boolean().optional()),
          visible: types.boolean(z.boolean().optional()),
          mainField: createMainFieldSchema(key),
        }),
        list: part({
          label: types.string(z.string().optional()),
          searchable: types.boolean(z.boolean().optional()),
          sortable: types.boolean(z.boolean().optional()),
        }),
      })
      .optional();

    return acc;
  }, {});

  return z.looseObject(shape);
};

const createLayoutsSchema = (schema: any, types: Types) => {
  const editAttributes = Object.keys(schema.attributes).filter((key) =>
    hasEditableAttribute(schema, key)
  );

  const createArraySchema = (item: z.ZodType) => {
    const required = schemas.withPath('is required and must be an array');
    const array = z.array(item, {
      error: (issue) => (issue.input === undefined ? required(issue) : undefined),
    });

    return types.isConfigFile ? array.optional() : array;
  };

  return z.looseObject({
    edit: createArraySchema(
      z.array(
        types.object({
          name: types.string(z.enum(editAttributes)),
          size: types.number(
            isInteger(z.number()).refine((value) => value > 0, {
              error: schemas.withPath('must be a positive number'),
            })
          ),
        })
      )
    ),
    list: createArraySchema(types.string(z.enum(getListableAttributes(schema)))),
  });
};
