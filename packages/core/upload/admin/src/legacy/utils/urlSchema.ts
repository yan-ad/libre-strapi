import { intlError, translatedErrors as errorsTrads } from '@strapi/admin/strapi-admin';
import * as z from 'zod/v4';

import { getTrad } from './getTrad';

const MAX_URLS = 20;

const isValidUrl = (value: string) => {
  try {
    new URL(value);

    return true;
  } catch {
    return false;
  }
};

/**
 * Messages are message descriptors rather than bare ids because these translations
 * interpolate values (`{min}`, `{max}`, `{number}`). Without `values`, react-intl
 * fails to format them and renders the raw placeholder. See strapi/strapi#19030.
 */
const getUrlsError = (value: string) => {
  const urls = value.split(/\r?\n/);

  if (urls.length > MAX_URLS) {
    return { ...errorsTrads.max, values: { max: MAX_URLS } };
  }

  const invalidCount = urls.filter((url) => !isValidUrl(url)).length;

  if (invalidCount === 0) {
    return undefined;
  }

  return {
    ...(invalidCount > 1
      ? {
          id: getTrad('form.upload-url.error.url.invalids'),
          defaultMessage: '{number} URLs are invalids',
        }
      : {
          id: getTrad('form.upload-url.error.url.invalid'),
          defaultMessage: 'One URL is invalid',
        }),
    values: { number: invalidCount },
  };
};

export const urlSchema = z.looseObject({
  urls: z.string().superRefine((value, ctx) => {
    const error = getUrlsError(value);

    if (error) {
      ctx.addIssue({ code: 'custom', message: intlError(error), input: value });
    }
  }),
});
