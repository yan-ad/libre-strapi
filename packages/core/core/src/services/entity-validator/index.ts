/**
 * Entity validator
 * Module that will validate input data for entity creation or edition
 */

import {
  cloneDeep,
  uniqBy,
  castArray,
  isNil,
  mergeWith,
  get,
  has,
  isEmpty,
  isObject,
} from 'lodash';
import jsonLogic from 'json-logic-js';
import * as strapiUtils from '@strapi/utils';
import type { Modules, UID, Struct, Schema } from '@strapi/types';
import { castBigInteger, Validators, type ValidatorMetas } from './validators';
import { field, invalid, lazy, noCast, type FieldOptions, type ValueType } from './field';

type CreateOrUpdate = 'creation' | 'update';

const { schemas, validateSchema, z } = strapiUtils;
const { withPath } = schemas;
const { isMediaAttribute, isScalarAttribute, getWritableAttributes } = strapiUtils.contentTypes;
const { isAnyToOne } = strapiUtils.relations;
const { ValidationError } = strapiUtils.errors;

type ID = { id: string | number };

type RelationSource = string | number | ID;

export type ComponentContext = {
  parentContent: {
    // The model of the parent content type that contains the current component.
    model: Struct.Schema;
    // The numeric id of the parent entity that contains the component.
    id?: number;
    // The options passed to the entity validator. From which we can extract
    // entity dimensions such as locale and publication state.
    options?: ValidatorContext;
  };
  // The path to the component within the parent content type schema.
  pathToComponent: string[];
  // If working with a repeatable component this contains the
  // full data of the repeatable component in the current entity.
  repeatableData: Modules.EntityValidator.Entity[];
  fullDynamicZoneContent?: Schema.Attribute.Value<Schema.Attribute.DynamicZone>;
};

interface WithComponentContext {
  componentContext?: ComponentContext;
}

interface ValidatorMeta<TAttribute = Schema.Attribute.AnyAttribute> extends WithComponentContext {
  attr: TAttribute;
  updatedAttribute: { name: string; value: any };
}

interface ValidatorContext {
  isDraft?: boolean;
  locale?: string | null;
  strictRelations?: boolean;
}

interface ModelValidatorMetas extends WithComponentContext {
  model: Struct.Schema;
  data: Record<string, unknown>;
  entity?: Modules.EntityValidator.Entity;
}

const isInteger = (value: unknown): value is number => Number.isInteger(value);

const addMinMax = (
  validator: strapiUtils.z.ZodArray,
  {
    attr,
    updatedAttribute,
  }: ValidatorMeta<Schema.Attribute.AnyAttribute & Schema.Attribute.MinMaxOption<string | number>>
) => {
  let nextValidator = validator;

  if (
    isInteger(attr.min) &&
    (('required' in attr && attr.required) ||
      (Array.isArray(updatedAttribute.value) && updatedAttribute.value.length > 0))
  ) {
    nextValidator = nextValidator.min(attr.min);
  }
  if (isInteger(attr.max)) {
    nextValidator = nextValidator.max(attr.max);
  }
  return nextValidator;
};

/**
 * On creation, a required attribute must be sent. On update, a missing attribute keeps its stored
 * value, so only `null` is rejected.
 */
const getPresence = (
  createOrUpdate: CreateOrUpdate,
  type: ValueType,
  required: boolean | undefined
): Pick<FieldOptions, 'missing' | 'nullable' | 'isNull'> => {
  if (!required) {
    return { nullable: true };
  }

  const isCreation = createOrUpdate === 'creation';
  const missing = isCreation ? withPath('must be defined.') : undefined;

  // `null` has the wrong type for the other types, which is the message they give
  if (type === 'mixed' || type === 'boolean') {
    return { missing, isNull: missing ?? withPath('cannot be null.') };
  }

  return { missing };
};

const getDefaultValue = (
  createOrUpdate: CreateOrUpdate,
  attr: Schema.Attribute.AnyAttribute & Schema.Attribute.DefaultOption<unknown>
): unknown => {
  if (createOrUpdate !== 'creation') {
    return undefined;
  }

  if (
    ((attr.type === 'component' && attr.repeatable) || attr.type === 'dynamiczone') &&
    !attr.required
  ) {
    return [];
  }

  return typeof attr.default === 'function' ? attr.default() : cloneDeep(attr.default);
};

/**
 * On update, a component sent without an `id` is created, not updated (see
 * `updateOrCreateComponent` in the document service). Its fields have no previous value to keep,
 * so in a non-draft write they are validated as on creation.
 */
const getComponentCreateOrUpdate = (
  createOrUpdate: CreateOrUpdate,
  componentData: unknown,
  options: ValidatorContext
): CreateOrUpdate => {
  if (
    createOrUpdate === 'update' &&
    options.isDraft !== true &&
    isObject(componentData) &&
    get(componentData, 'id') === undefined
  ) {
    return 'creation';
  }

  return createOrUpdate;
};

/**
 * The items of a repeatable component or a dynamic zone must be objects. A JSON string is not
 * parsed into one: the sanitizers that run before the validator only visit objects, so the fields
 * of a string item would never be sanitized.
 */
const isInvalidListItem = (item: unknown) =>
  !isNil(item) && (typeof item !== 'object' || Array.isArray(item));

/** One item of a repeatable component or a dynamic zone. */
const listItem = (getSchema: (item: any) => strapiUtils.z.ZodType) =>
  lazy((item) =>
    isInvalidListItem(item)
      ? invalid(withPath('must be an object'))
      : field({
          type: 'object',
          cast: noCast,
          getDefault: () => ({}),
          schema: isNil(item) ? undefined : getSchema(item),
        })
  );

const createComponentValidator =
  (createOrUpdate: CreateOrUpdate) =>
  (
    {
      attr,
      updatedAttribute,
      componentContext,
    }: ValidatorMeta<Schema.Attribute.Component<UID.Component, boolean>>,
    options: ValidatorContext
  ): FieldOptions => {
    const model = strapi.getModel(attr.component);
    if (!model) {
      throw new Error('Validation failed: Model not found');
    }

    if (attr?.repeatable) {
      const validator = z.array(
        listItem((item) =>
          createModelValidator(getComponentCreateOrUpdate(createOrUpdate, item, options))(
            { componentContext, model, data: item },
            options
          )
        )
      );

      return {
        type: 'array',
        cast: noCast,
        ...getPresence(createOrUpdate, 'array', true),
        schema: options.isDraft ? validator : addMinMax(validator, { attr, updatedAttribute }),
      };
    }

    return {
      type: 'object',
      cast: noCast,
      ...getPresence(createOrUpdate, 'object', !options.isDraft && attr.required),
      schema: createModelValidator(
        getComponentCreateOrUpdate(createOrUpdate, updatedAttribute.value, options)
      )({ model, data: updatedAttribute.value, componentContext }, options),
    };
  };

const createDzValidator =
  (createOrUpdate: CreateOrUpdate) =>
  (
    { attr, updatedAttribute, componentContext }: ValidatorMeta,
    options: ValidatorContext
  ): FieldOptions => {
    const validator = z.array(
      listItem((item) => {
        const model = strapi.getModel(get(item, '__component'));
        const shape = {
          __component: field({
            type: 'string',
            missing: withPath('is a required field'),
            schema: z.enum(Object.keys(strapi.components)),
          }),
        };

        return model
          ? createModelValidator(getComponentCreateOrUpdate(createOrUpdate, item, options))(
              { model, data: item, componentContext },
              options
            ).extend(shape)
          : z.looseObject(shape);
      })
    );

    return {
      type: 'array',
      cast: noCast,
      ...getPresence(createOrUpdate, 'array', true),
      schema: options.isDraft ? validator : addMinMax(validator, { attr, updatedAttribute }),
    };
  };

/**
 * A relation/media value can be supplied in several shapes: a bare id, an array of ids,
 * or a connect/set object (`{ connect: [...] }` / `{ set: [...] }`). This normalises all
 * of them to "does this attach at least one entry?" so required validation is consistent
 * regardless of the input shape (mirrors `buildRelationsStore`'s source extraction).
 */
const hasRelationValue = (value: unknown): boolean => {
  if (isNil(value)) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  if (isObject(value)) {
    const connect = (value as { connect?: unknown }).connect;
    const set = (value as { set?: unknown }).set;

    if (!isNil(connect)) {
      return Array.isArray(connect) ? connect.length > 0 : true;
    }
    if (!isNil(set)) {
      return Array.isArray(set) ? set.length > 0 : true;
    }

    // Any other object shape (e.g. a bare `{ id }`) counts as a value.
    return true;
  }

  return true;
};

/**
 * A disconnect-only update payload removes entries without adding or replacing any:
 * actual removals in `disconnect`, no `set`, and no effective additions in `connect`.
 * `connect` counts as "no additions" when absent OR an empty array — the Content Manager
 * initializes every relation as `{ connect: [], disconnect: [] }` and keeps `connect: []`
 * in place when the user only removes entries, so `{ connect: [], disconnect: [id] }`
 * is the shape real admin saves produce. A payload with empty `disconnect` (nothing
 * removed) is NOT disconnect-only — it's the CM's untouched-relation no-op.
 */
const isDisconnectOnly = (value: unknown): boolean => {
  if (!isObject(value)) {
    return false;
  }

  const { connect, set, disconnect } = value as {
    connect?: unknown;
    set?: unknown;
    disconnect?: unknown;
  };

  if (!isNil(set)) {
    return false;
  }

  const hasAdditions = !isNil(connect) && (!Array.isArray(connect) || connect.length > 0);
  if (hasAdditions) {
    return false;
  }

  return !isNil(disconnect) && (!Array.isArray(disconnect) || disconnect.length > 0);
};

/**
 * Decides whether a required media/relation value should be rejected as empty,
 * mirroring the scalar `required` semantics:
 *
 * - creation (`notNil` analogue): an absent key is a failure — the field must be
 *   populated, so anything without a value (`undefined`/`null`/`[]`/empty `set`/`connect`)
 *   is rejected.
 * - update (`notNull` analogue): an absent key keeps the existing value, so it passes.
 *   Only reject when the request is present AND leaves the field empty. A bare
 *   `{ connect: [] }` (no `set`) neither adds nor removes anything → treated as a no-op
 *   that passes; `{ set: [] }` / `null` / `[]` explicitly empty the field → rejected.
 *
 * `isToOne` marks a to-one relation / single media, which can hold at most one entry.
 * For those, a disconnect-only update (`{ disconnect: [...] }` with no `connect`/`set`)
 * always leaves the field empty — no DB read needed — so it is rejected on non-draft
 * updates. To-many fields can still hold other entries after a disconnect, so their
 * resulting state can't be known without a DB read and they fall through to a pass
 * (publish re-validates the populated draft for D&P types; documented limitation for
 * non-D&P, tied to the null→[] follow-up).
 *
 * On creation there are no existing rows, so a disconnect-only payload attaches nothing
 * and always leaves the field empty — for both to-one and to-many — so it is rejected
 * regardless of `isToOne`.
 */
const relationRequiredFails = (
  createOrUpdate: CreateOrUpdate,
  value: unknown,
  isToOne: boolean
): boolean => {
  if (createOrUpdate === 'creation') {
    // No existing rows on create, so a disconnect attaches nothing and the field stays
    // empty for both to-one and to-many — reject it before the generic value check, which
    // would otherwise treat the bare `{ disconnect: [...] }` object as a present value.
    if (isDisconnectOnly(value)) {
      return true;
    }
  }

  if (createOrUpdate === 'update') {
    // Absent key on update = keep the existing value.
    if (value === undefined) {
      return false;
    }

    if (isDisconnectOnly(value)) {
      // A disconnect on a to-one/single field deterministically empties it; on a to-many
      // field the resulting state depends on the current DB rows, so we can't reject here.
      return isToOne;
    }

    // A connect-only empty is a no-op, not an emptying operation.
    if (isObject(value) && !isNil((value as { connect?: unknown }).connect)) {
      const connect = (value as { connect?: unknown }).connect;
      const hasSet = !isNil((value as { set?: unknown }).set);
      if (!hasSet && Array.isArray(connect) && connect.length === 0) {
        return false;
      }
    }
  }

  return !hasRelationValue(value);
};

/**
 * Relational required constraints are only enforced under the strictRelations flag, and never for
 * drafts (mirrors scalar `required` handling via `!isDraft`). A value can arrive as an id, an
 * array, or a connect/set object, so checking that it is present is not enough.
 */
const createRelationalValidator = (
  createOrUpdate: CreateOrUpdate,
  { attr, updatedAttribute }: ValidatorMeta<Schema.Attribute.Relation | Schema.Attribute.Media>,
  options: ValidatorContext
) => {
  if (!options.strictRelations || options.isDraft || !attr.required) {
    return z.any().optional();
  }

  // A to-one relation or a single media holds at most one entry, so a disconnect-only update
  // always empties it.
  const isToOne = attr.type === 'media' ? !attr.multiple : isAnyToOne(attr);

  return schemas
    .anyInput()
    .refine(() => !relationRequiredFails(createOrUpdate, updatedAttribute.value, isToOne), {
      error: `${updatedAttribute.name} must be defined.`,
    });
};

/** The type that a value is cast to. An attribute type that is not listed is not cast. */
const FIELD_TYPES: Partial<Record<Schema.Attribute.Kind, ValueType>> = {
  string: 'string',
  text: 'string',
  richtext: 'string',
  password: 'string',
  email: 'string',
  uid: 'string',
  enumeration: 'string',
  boolean: 'boolean',
  integer: 'number',
  float: 'number',
  decimal: 'number',
  blocks: 'array',
};

const getScalarCast = (type: Schema.Attribute.Kind): FieldOptions['cast'] => {
  // A value that is not a string is an error in a text attribute, but not in an enumeration
  if (FIELD_TYPES[type] === 'string' && type !== 'enumeration') {
    return noCast;
  }

  return type === 'biginteger' ? castBigInteger : undefined;
};

const createScalarAttributeValidator =
  (createOrUpdate: CreateOrUpdate) =>
  (metas: ValidatorMeta, options: ValidatorContext): FieldOptions => {
    const { attr } = metas;
    const type = FIELD_TYPES[attr.type] ?? 'mixed';

    return {
      type,
      cast: getScalarCast(attr.type),
      ...getPresence(createOrUpdate, type, !options.isDraft && attr.required),
      schema: has(Validators, attr.type)
        ? (Validators as any)[attr.type](metas, options)
        : undefined,
    };
  };

const createAttributeValidator =
  (createOrUpdate: CreateOrUpdate) =>
  (metas: ValidatorMetas, options: ValidatorContext): strapiUtils.z.ZodType => {
    const { attr, updatedAttribute, componentContext } = metas;

    // If field is conditionally invisible, skip all validation for it
    if (attr.conditions?.visible && !jsonLogic.apply(attr.conditions.visible, metas.data)) {
      return z.any().optional();
    }

    const getDefault = () => getDefaultValue(createOrUpdate, attr);

    if (isMediaAttribute(attr) || attr.type === 'relation') {
      return createRelationalValidator(
        createOrUpdate,
        { attr: attr as Schema.Attribute.Relation | Schema.Attribute.Media, updatedAttribute },
        options
      );
    }

    if (isScalarAttribute(attr)) {
      return field({
        ...createScalarAttributeValidator(createOrUpdate)(metas, options),
        getDefault,
      });
    }

    if (attr.type === 'component' && componentContext) {
      // Build the path to the component within the parent content type schema.
      const pathToComponent = [...(componentContext.pathToComponent ?? []), updatedAttribute.name];

      // If working with a repeatable component, determine the repeatable data
      // based on the component's path.

      // In order to validate the repeatable within this entity we need
      // access to the full repeatable data. In case we are validating a
      // nested component within a repeatable.
      // Hence why we set this up when the path to the component is only one level deep.
      const repeatableData = (
        attr.repeatable && pathToComponent.length === 1
          ? updatedAttribute.value
          : componentContext.repeatableData
      ) as Modules.EntityValidator.Entity[];

      return field({
        ...createComponentValidator(createOrUpdate)(
          {
            componentContext: { ...componentContext, pathToComponent, repeatableData },
            attr,
            updatedAttribute,
          },
          options
        ),
        getDefault,
      });
    }

    if (attr.type === 'dynamiczone' && componentContext) {
      return field({
        ...createDzValidator(createOrUpdate)(
          {
            attr,
            updatedAttribute,
            componentContext: {
              ...componentContext,
              fullDynamicZoneContent: updatedAttribute.value,
              pathToComponent: [...componentContext.pathToComponent, updatedAttribute.name],
            },
          },
          options
        ),
        getDefault,
      });
    }

    return field({ type: 'mixed', nullable: true, getDefault });
  };

/**
 * Conditional visibility is evaluated against the written data. On creation, an attribute
 * missing from the payload is stored with its schema default, so the condition must see that
 * default. On update, a missing attribute keeps its stored value, which is not known here.
 * Only used to evaluate conditions: the validated payload is left untouched.
 */
const getVisibilityData = (
  createOrUpdate: CreateOrUpdate,
  model: Struct.Schema,
  data: Record<string, unknown>
): Record<string, unknown> => {
  if (createOrUpdate !== 'creation' || isObject(data) === false) {
    return data;
  }

  return Object.entries(model.attributes).reduce((visibilityData, [attributeName, attribute]) => {
    if (
      visibilityData[attributeName] !== undefined ||
      'default' in attribute === false ||
      attribute.default === undefined
    ) {
      return visibilityData;
    }

    const defaultValue =
      typeof attribute.default === 'function' ? attribute.default() : attribute.default;

    return { ...visibilityData, [attributeName]: defaultValue };
  }, data);
};

const createModelValidator =
  (createOrUpdate: CreateOrUpdate) =>
  ({ componentContext, model, data, entity }: ModelValidatorMetas, options: ValidatorContext) => {
    const writableAttributes = model ? getWritableAttributes(model as any) : [];
    const visibilityData = model ? getVisibilityData(createOrUpdate, model, data) : data;

    const schema = writableAttributes.reduce(
      (validators, attributeName) => {
        const metas = {
          attr: model.attributes[attributeName],
          updatedAttribute: { name: attributeName, value: get(data, attributeName) },
          data: visibilityData,
          model,
          entity,
          componentContext,
        };

        const validator = createAttributeValidator(createOrUpdate)(metas, options);

        validators[attributeName] = validator;

        return validators;
      },
      {} as Record<string, strapiUtils.z.ZodType>
    );

    return z.looseObject(schema);
  };

const createValidateEntity = (createOrUpdate: CreateOrUpdate) => {
  return async <
    TUID extends UID.ContentType,
    TData extends Modules.EntityService.Params.Data.Input<TUID>,
  >(
    model: Schema.ContentType<TUID>,
    data: TData | Partial<TData> | undefined,
    options?: ValidatorContext,
    entity?: Modules.EntityValidator.Entity
  ): Promise<TData> => {
    if (!isObject(data)) {
      const { displayName } = model.info;

      throw new ValidationError(
        `Invalid payload submitted for the ${createOrUpdate} of an entity of type ${displayName}. Expected an object, but got ${typeof data}`
      );
    }

    const schema = createModelValidator(createOrUpdate)(
      {
        model,
        data,
        entity,
        componentContext: {
          // Set up the initial component context.
          // Keeping track of parent content type context in which a component will be used.
          // This is necessary to validate component field constraints such as uniqueness.
          parentContent: {
            id: entity?.id,
            model,
            options,
          },
          pathToComponent: [],
          repeatableData: [],
        },
      },
      {
        isDraft: options?.isDraft ?? false,
        locale: options?.locale ?? null,
        strictRelations: options?.strictRelations ?? false,
      }
    ).superRefine(
      async (value, ctx) => {
        try {
          await checkRelationsExist(buildRelationsStore({ uid: model.uid, data: value }));
        } catch (e) {
          ctx.addIssue({
            code: 'custom',
            message: (e instanceof ValidationError && e.message) || 'Invalid relations',
            input: value,
          });
        }
      },
      // Runs even if a field is invalid, to report every error at once
      { when: () => true }
    );

    // An error that is not a validation error, for example of the database, rejects as is: the
    // request fails with a 500 and the error is logged.
    const validator = field({ type: 'object', schema });

    return validateSchema(validator)(data) as Promise<TData>;
  };
};

/**
 * Builds an object containing all the media and relations being associated with an entity
 */
const buildRelationsStore = <TUID extends UID.Schema>({
  uid,
  data,
}: {
  uid: TUID;
  data: Record<string, unknown> | null;
}): Record<string, ID[]> => {
  if (!uid) {
    throw new ValidationError(`Cannot build relations store: "uid" is undefined`);
  }

  if (isEmpty(data)) {
    return {};
  }

  const currentModel = strapi.getModel(uid);

  return Object.keys(currentModel.attributes).reduce(
    (result, attributeName: string) => {
      const attribute = currentModel.attributes[attributeName];
      const value = data[attributeName];

      if (isNil(value)) {
        return result;
      }

      switch (attribute.type) {
        case 'relation':
        case 'media': {
          if (
            attribute.type === 'relation' &&
            (attribute.relation === 'morphToMany' || attribute.relation === 'morphToOne')
          ) {
            // TODO: handle polymorphic relations
            break;
          }

          const target = attribute.type === 'media' ? 'plugin::upload.file' : attribute.target;
          // As there are multiple formats supported for associating relations
          // with an entity, the value here can be an: array, object or number.
          let source: RelationSource[];
          if (Array.isArray(value)) {
            source = value;
          } else if (isObject(value)) {
            if ('connect' in value && !isNil(value.connect)) {
              source = value.connect as RelationSource[];
            } else if ('set' in value && !isNil(value.set)) {
              source = value.set as RelationSource[];
            } else {
              source = [];
            }
          } else {
            source = castArray(value as RelationSource);
          }
          const idArray = source.map((v) => ({
            id: typeof v === 'object' ? v.id : v,
          }));

          // Update the relationStore to keep track of all associations being made
          // with relations and media.
          result[target] = result[target] || [];
          result[target].push(...idArray);
          break;
        }
        case 'component': {
          return castArray(value).reduce((relationsStore, componentValue) => {
            if (!attribute.component) {
              throw new ValidationError(
                `Cannot build relations store from component, component identifier is undefined`
              );
            }

            return mergeWith(
              relationsStore,
              buildRelationsStore({
                uid: attribute.component,
                data: componentValue as Record<string, unknown>,
              }),
              (objValue, srcValue) => {
                if (Array.isArray(objValue)) {
                  return objValue.concat(srcValue);
                }
              }
            );
          }, result) as Record<string, ID[]>;
        }
        case 'dynamiczone': {
          return castArray(value).reduce((relationsStore, dzValue) => {
            // An item that is not an object holds no relation. The dynamic zone validator
            // reports it.
            if (isNil(dzValue) || isInvalidListItem(dzValue)) {
              return relationsStore;
            }

            const value = dzValue as Record<string, unknown>;
            if (!value.__component) {
              throw new ValidationError(
                `Cannot build relations store from dynamiczone, component identifier is undefined`
              );
            }

            return mergeWith(
              relationsStore,
              buildRelationsStore({
                uid: value.__component as UID.Component,
                data: value,
              }),
              (objValue, srcValue) => {
                if (Array.isArray(objValue)) {
                  return objValue.concat(srcValue);
                }
              }
            );
          }, result) as Record<string, ID[]>;
        }
        default:
          break;
      }

      return result;
    },
    {} as Record<string, ID[]>
  );
};

/**
 * Iterate through the relations store and validates that every relation or media
 * mentioned exists
 */
const checkRelationsExist = async (relationsStore: Record<string, ID[]> = {}) => {
  const evaluate = async ([key, value]: [string, ID[]]) => {
    const uniqueValues = uniqBy(value, `id`);

    // Relations sent with empty connect and disconnect lists leave nothing to look up
    if (uniqueValues.length === 0) {
      return;
    }

    const count = await strapi.db.query(key as UID.Schema).count({
      where: {
        id: {
          $in: uniqueValues.map((v) => v.id),
        },
      },
    });

    if (count !== uniqueValues.length) {
      throw new ValidationError(
        `${
          uniqueValues.length - count
        } relation(s) of type ${key} associated with this entity do not exist`
      );
    }
  };

  const entries = Object.entries(relationsStore);

  // One connection inside a transaction: pg rejects overlapping `client.query()` calls, so run these one at a time there
  if (strapi.db?.inTransaction?.()) {
    for (const entry of entries) {
      await evaluate(entry);
    }

    return;
  }

  await Promise.all(entries.map(evaluate));
};

const entityValidator: Modules.EntityValidator.EntityValidator = {
  validateEntityCreation: createValidateEntity('creation'),
  validateEntityUpdate: createValidateEntity('update'),
};

export default entityValidator;
