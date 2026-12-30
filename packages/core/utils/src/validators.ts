import * as z from 'zod/v4';

import { ValidationError } from './errors';
import { printValue } from './print-value';

type Path = readonly PropertyKey[];

/** Writes an issue path the way messages show it: `items[0].name`. */
const formatIssuePath = (path: Path = []): string =>
  path.reduce<string>((label, key) => {
    if (typeof key === 'number') {
      return `${label}[${key}]`;
    }

    const name = String(key);

    if (name.includes('.')) {
      return `${label}["${name}"]`;
    }

    return label === '' ? name : `${label}.${name}`;
  }, '');

const TYPE_NAMES: Record<string, string> = { record: 'object', int: 'number', nan: 'number' };

/** `originalInput` is the value before a cast, which the message shows when it differs. */
const notTypeMessage = (
  label: string,
  expected: string,
  input: unknown,
  originalInput: unknown = input
) => {
  const isCast =
    originalInput !== null && originalInput !== undefined && !Object.is(originalInput, input);

  return `${label} must be a \`${TYPE_NAMES[expected] ?? expected}\` type, but the final value was: \`${printValue(input, true)}\`${
    isCast ? ` (cast from the value \`${printValue(originalInput, true)}\`).` : '.'
  }`;
};

/**
 * The message of an issue whose schema sets none. API clients read these messages, so their wording
 * is part of the API: change it with care.
 */
const getIssueMessage = (issue: z.core.$ZodRawIssue): string | undefined => {
  const label = formatIssuePath(issue.path) || 'this';
  const { input } = issue;

  switch (issue.code) {
    case 'invalid_type': {
      if (input === undefined) {
        return `${label} is a required field`;
      }

      if (issue.expected === 'int' && typeof input === 'number') {
        return `${label} must be an integer`;
      }

      return notTypeMessage(label, String(issue.expected), input);
    }
    case 'invalid_value': {
      if (input === undefined) {
        return `${label} is a required field`;
      }

      const values = issue.values as unknown[];
      const types = new Set(values.map((value) => typeof value));

      if (types.size === 1 && !types.has(typeof input)) {
        return notTypeMessage(label, [...types][0], input);
      }

      return `${label} must be one of the following values: ${values.join(', ')}`;
    }
    case 'too_small': {
      const { origin, minimum } = issue;

      if (origin === 'string') {
        return issue.exact
          ? `${label} must be exactly ${minimum} characters`
          : `${label} must be at least ${minimum} characters`;
      }

      if (origin === 'array') {
        return issue.exact
          ? `${label} must have ${minimum} items`
          : `${label} field must have at least ${minimum} items`;
      }

      return issue.inclusive === false
        ? `${label} must be greater than ${minimum}`
        : `${label} must be greater than or equal to ${minimum}`;
    }
    case 'too_big': {
      const { origin, maximum } = issue;

      if (origin === 'string') {
        return issue.exact
          ? `${label} must be exactly ${maximum} characters`
          : `${label} must be at most ${maximum} characters`;
      }

      if (origin === 'array') {
        return issue.exact
          ? `${label} must have ${maximum} items`
          : `${label} field must have less than or equal to ${maximum} items`;
      }

      return issue.inclusive === false
        ? `${label} must be less than ${maximum}`
        : `${label} must be less than or equal to ${maximum}`;
    }
    case 'invalid_format': {
      if (issue.format === 'regex') {
        return `${label} must match the following: "${issue.pattern}"`;
      }

      if (issue.format === 'email') {
        return `${label} must be a valid email`;
      }

      if (issue.format === 'url') {
        return `${label} must be a valid URL`;
      }

      return `${label} is invalid`;
    }
    case 'unrecognized_keys':
      return `${label} field has unspecified keys: ${(issue.keys as string[]).join(', ')}`;
    case 'invalid_union':
      return input === undefined ? `${label} is a required field` : `${label} is invalid`;
    case 'custom':
      return `${label} is invalid`;
    default:
      return undefined;
  }
};

interface FormattedError {
  path: string[];
  message: string;
  name: 'ValidationError';
  value: unknown;
}

const formatValidationErrors = (error: z.ZodError) => {
  const wrongTypes = new Set(
    error.issues
      .filter(({ code }) => code === 'invalid_type')
      .map(({ path }) => path.map(String).join('.'))
  );

  const errors = error.issues
    // Zod also checks the length of a string that should be an array
    .filter(
      ({ code, path }) =>
        (code !== 'too_small' && code !== 'too_big') || !wrongTypes.has(path.map(String).join('.'))
    )
    .map((issue): FormattedError => ({
      path: issue.path.map(String),
      message: issue.message,
      name: 'ValidationError',
      value: issue.input,
    }));

  return {
    errors,
    message: errors.length === 1 ? errors[0].message : `${errors.length} errors occurred`,
  };
};

/** The message of each issue that a `ValidationError` lists. */
const getErrorMessages = ({ message, details }: ValidationError): string[] => {
  const list = (details as { errors?: FormattedError[] } | undefined)?.errors;

  return Array.isArray(list) ? list.map((error) => error.message) : [message];
};

const parseParams = { error: getIssueMessage, reportInput: true };

const toOutput = <T>(result: z.ZodSafeParseResult<T>, errorMessage?: string): T => {
  if (result.success) {
    return result.data;
  }

  const { message, errors } = formatValidationErrors(result.error);

  throw new ValidationError(errorMessage || message, { errors });
};

/**
 * Turns a Zod schema into a function that returns the parsed value, or throws a `ValidationError`
 * that lists every issue in `details.errors`. The HTTP layer answers 400 with it.
 *
 * `z.object()` drops the keys it does not know. Use `z.looseObject()` to keep them, and
 * `z.strictObject()` to reject them.
 */
const validateSchema =
  <TSchema extends z.ZodType>(schema: TSchema) =>
  async (data: unknown, errorMessage?: string): Promise<z.output<TSchema>> =>
    toOutput(await schema.safeParseAsync(data, parseParams), errorMessage);

/** `validateSchema` for a schema without async checks. */
const validateSchemaSync =
  <TSchema extends z.ZodType>(schema: TSchema) =>
  (data: unknown, errorMessage?: string): z.output<TSchema> =>
    toOutput(schema.safeParse(data, parseParams), errorMessage);

export {
  formatIssuePath,
  formatValidationErrors,
  getErrorMessages,
  getIssueMessage,
  notTypeMessage,
  validateSchema,
  validateSchemaSync,
};
export type { FormattedError };
