import { getValidationErrors } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

import type { MessageDescriptor, PrimitiveType } from 'react-intl';

interface TranslationMessage extends MessageDescriptor {
  values?: Record<string, PrimitiveType>;
}

/** The limit of a `min` or `max` rule, which the message of the rule may show. */
const getValues = (issue: z.core.$ZodIssue): Record<string, PrimitiveType> => {
  if (issue.code === 'too_small') {
    return { min: Number(issue.minimum) };
  }

  if (issue.code === 'too_big') {
    return { max: Number(issue.maximum) };
  }

  return {};
};

/** Reads a message back when it was written with `intlError`. */
const readMessage = (issue: z.core.$ZodIssue): string | TranslationMessage =>
  getValidationErrors(new z.ZodError([{ ...issue, path: ['message'] }])).message;

/** Turns a Zod error into the errors of the modal, by dotted path. The last issue of a field wins. */
const getInnerErrors = (error: z.ZodError): Record<string, TranslationMessage> =>
  error.issues.reduce<Record<string, TranslationMessage>>((acc, issue) => {
    if (issue.path.length > 0) {
      const message = readMessage(issue);
      const descriptor =
        typeof message === 'string' ? { id: message, defaultMessage: message } : message;

      acc[issue.path.join('.')] = {
        ...descriptor,
        values: { ...getValues(issue), ...descriptor.values },
      };
    }

    return acc;
  }, {});

export { getInnerErrors };
