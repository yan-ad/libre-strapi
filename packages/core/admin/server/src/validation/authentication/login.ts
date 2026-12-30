import { validateSchema, z } from '@strapi/utils';
import { deviceId } from '../common-validators';

/**
 * Validates optional session-related fields for login requests.
 * Does not constrain credential fields (email/password) handled by passport: other keys may be
 * present.
 */
const schema = z.looseObject({
  deviceId: deviceId.optional(),
  rememberMe: z.boolean().optional(),
});

export default validateSchema(schema.optional());
