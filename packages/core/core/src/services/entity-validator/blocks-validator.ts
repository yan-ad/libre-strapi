import { isValidBlocksLink, schemas, z } from '@strapi/utils';
import { field, invalid, lazy, type FieldOptions, type ValueType } from './field';

const isRequired = schemas.withPath('is a required field');

const optional = (type: ValueType) => field({ type });

const nullable = (type: ValueType) => field({ type, nullable: true });

const required = (type: ValueType, options: Omit<FieldOptions, 'type'> = {}) =>
  field({ type, missing: isRequired, ...options });

const requiredString = () => required('string', { schema: schemas.requiredString() });

const oneOf = (...values: string[]) => required('string', { schema: z.enum(values) });

const node = (shape: Record<string, z.ZodType>) =>
  field({ type: 'object', schema: z.looseObject(shape) });

const listOf = (item: z.ZodType, emptyMessage?: string) => {
  const list = z.array(item);

  return required('array', {
    schema: emptyMessage ? list.min(1, { error: emptyMessage }) : list,
  });
};

const textNodeValidator = node({
  type: oneOf('text'),
  text: field({
    type: 'string',
    missing: 'Text must be defined with at least an empty string',
  }),
  bold: optional('boolean'),
  italic: optional('boolean'),
  underline: optional('boolean'),
  strikethrough: optional('boolean'),
  code: optional('boolean'),
});

const INVALID_LINK = 'Please specify a valid link.';

const linkNodeValidator = node({
  type: oneOf('link'),
  url: field({
    type: 'string',
    missing: INVALID_LINK,
    schema: z.string().refine(isValidBlocksLink, { error: INVALID_LINK }),
  }),
  children: listOf(textNodeValidator),
});

const inlineNodeValidator = lazy((value: { type: string } | null | undefined) => {
  switch (value?.type) {
    case 'text':
      return textNodeValidator;
    case 'link':
      return linkNodeValidator;
    default:
      return invalid('Inline node must be Text or Link');
  }
});

const paragraphNodeValidator = node({
  type: oneOf('paragraph'),
  children: listOf(
    inlineNodeValidator,
    'Paragraph node children must have at least one Text or Link node'
  ),
});

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6];

const headingNodeValidator = node({
  type: oneOf('heading'),
  level: required('number', { schema: z.literal(HEADING_LEVELS) }),
  children: listOf(
    inlineNodeValidator,
    'Heading node children must have at least one Text or Link node'
  ),
});

const quoteNodeValidator = node({
  type: oneOf('quote'),
  children: listOf(
    inlineNodeValidator,
    'Quote node children must have at least one Text or Link node'
  ),
});

const codeBlockValidator = node({
  type: oneOf('code'),
  language: nullable('string'),
  children: listOf(
    textNodeValidator,
    'Quote node children must have at least one Text or Link node'
  ),
});

const listItemNode = node({
  type: oneOf('list-item'),
  children: listOf(inlineNodeValidator),
});

// Allow children to be either a listItemNode or a listNode itself
const listChildrenValidator: z.ZodType = lazy((value: { type: string } | null | undefined) => {
  switch (value?.type) {
    case 'list':
      return listNodeValidator;
    case 'list-item':
      return listItemNode;
    default:
      return invalid('Inline node must be list-item or list');
  }
});

const listNodeValidator = node({
  type: oneOf('list'),
  format: oneOf('ordered', 'unordered'),
  children: listOf(
    listChildrenValidator,
    'List node children must have at least one ListItem or ListNode'
  ),
});

const imageNodeValidator = node({
  type: oneOf('image'),
  image: field({
    type: 'object',
    // Reports each required key of a missing image
    getDefault: () => ({}),
    schema: z.looseObject({
      name: requiredString(),
      alternativeText: nullable('string'),
      url: requiredString(),
      caption: nullable('string'),
      width: required('number'),
      height: required('number'),
      formats: nullable('object'),
      hash: requiredString(),
      ext: requiredString(),
      mime: requiredString(),
      size: required('number'),
      previewUrl: nullable('string'),
      provider: requiredString(),
      provider_metadata: z.any().optional(),
      createdAt: requiredString(),
      updatedAt: requiredString(),
    }),
  }),
  children: listOf(inlineNodeValidator),
});

const blockNodeValidator = lazy((value: { type: string } | null | undefined) => {
  switch (value?.type) {
    case 'paragraph':
      return paragraphNodeValidator;
    case 'heading':
      return headingNodeValidator;
    case 'quote':
      return quoteNodeValidator;
    case 'list':
      return listNodeValidator;
    case 'image':
      return imageNodeValidator;
    case 'code':
      return codeBlockValidator;
    default:
      return invalid('Block node is of invalid type');
  }
});

const blocksValidatorSchema = z.array(blockNodeValidator);

export const blocksValidator = () => blocksValidatorSchema;
