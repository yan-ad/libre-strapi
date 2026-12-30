import { schemas, z } from '@strapi/utils';

const emailValidator = z.string().refine(schemas.isEmail, { error: 'Invalid email address' });

/** The first error message of a value, or `undefined` when it is valid. */
const getError = (schema: z.ZodType, value: unknown): string | undefined =>
  schema.safeParse(value).error?.issues[0].message;

/** Prompts only take a lowercase email. */
const validateEmailAnswer = (value: string): true | string =>
  getError(emailValidator, value) ?? (value === value.toLowerCase() || value.toLowerCase());

export { emailValidator, getError, validateEmailAnswer };
