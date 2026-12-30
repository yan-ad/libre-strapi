import { intlError, translatedErrors } from '@strapi/strapi/admin';
import * as z from 'zod/v4';

// eslint-disable-next-line prefer-regex-literals
const URL_REGEX = new RegExp('(^$)|((.+:\\/\\/.*)(d*)\\/?(.*))');

const INVALID_URL = intlError({
  id: translatedErrors.regex.id,
  defaultMessage: 'This is not a valid URL',
});

const schema = z
  .looseObject({
    email_confirmation_redirection: z.string().nullish(),
    email_reset_password: z.string().regex(URL_REGEX, { error: INVALID_URL }).nullish(),
  })
  // The redirection only matters when the confirmation is enabled
  .superRefine((values, ctx) => {
    const { email_confirmation: enabled, email_confirmation_redirection: url } = values;

    if (enabled !== true || (url && URL_REGEX.test(url))) {
      return;
    }

    ctx.addIssue({
      code: 'custom',
      path: ['email_confirmation_redirection'],
      message: url ? INVALID_URL : intlError(translatedErrors.required),
      input: url,
    });
  });

export default schema;
