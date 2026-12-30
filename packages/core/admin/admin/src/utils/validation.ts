import * as z from 'zod/v4';

import { EMAIL_REGEX } from './emailRegex';
import { setIn, getIn } from './objects';
import { translatedErrors } from './translatedErrors';

import type { MessageDescriptor, PrimitiveType } from 'react-intl';

interface IntlErrorMessage extends MessageDescriptor {
  values?: Record<string, PrimitiveType>;
}

/** Passes an empty string, as an optional field holds one. */
const isEmail = (value: string): boolean => value === '' || EMAIL_REGEX.test(value);

const INTL_PREFIX = 'intl:';

/**
 * Zod only carries messages that are strings. This writes a translation message as one, and
 * `getValidationErrors` reads it back.
 *
 * @example z.string().min(1, { error: intlError(translatedErrors.required) })
 */
const intlError = (message: IntlErrorMessage): string => `${INTL_PREFIX}${JSON.stringify(message)}`;

const parseMessage = (message: string): string | IntlErrorMessage =>
  message.startsWith(INTL_PREFIX) ? JSON.parse(message.slice(INTL_PREFIX.length)) : message;

/** Writes an issue path the way field names are written: `items[0].name`. */
const formatIssuePath = (path: readonly PropertyKey[]): string =>
  path.reduce<string>((name, key) => {
    if (typeof key === 'number') {
      return `${name}[${key}]`;
    }

    return name === '' ? String(key) : `${name}.${String(key)}`;
  }, '');

/** The message of a missing value whose schema sets none. */
const getIssueMessage = (issue: z.core.$ZodRawIssue): string | undefined =>
  issue.input === undefined || issue.input === null
    ? intlError(translatedErrors.required)
    : undefined;

/** Turns a Zod error into the error object of a form. The first issue of a field wins. */
const getValidationErrors = (error: z.ZodError): Record<string, any> =>
  error.issues.reduce<Record<string, any>>((errors, issue) => {
    const name = formatIssuePath(issue.path);

    return getIn(errors, name) ? errors : setIn(errors, name, parseMessage(issue.message));
  }, {});

/** Checks form values. It throws a `ZodError`, which `getValidationErrors` turns into form errors. */
const validateValues = <TSchema extends z.ZodType>(
  schema: TSchema,
  values: unknown
): Promise<z.output<TSchema>> =>
  schema.parseAsync(values, { error: getIssueMessage, reportInput: true });

/**
 * The `validate` function of a Formik form.
 *
 * @example <Formik validate={toFormikValidate(schema)} />
 */
const toFormikValidate =
  (schema: z.ZodType) =>
  async (values: unknown): Promise<Record<string, any>> => {
    try {
      await validateValues(schema, values);
      return {};
    } catch (error) {
      if (error instanceof z.ZodError) {
        return getValidationErrors(error);
      }

      throw error;
    }
  };

/** A string that is not empty. The message also covers a missing or null value. */
const requiredString = (message: IntlErrorMessage | string) => {
  const error = typeof message === 'string' ? message : intlError(message);

  return z.string({ error }).min(1, { error });
};

export {
  formatIssuePath,
  getValidationErrors,
  intlError,
  isEmail,
  requiredString,
  toFormikValidate,
  validateValues,
};
export type { IntlErrorMessage };
