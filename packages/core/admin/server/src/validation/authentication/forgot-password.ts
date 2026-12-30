import { validateSchema, z } from '@strapi/utils';
import validators, { required } from '../common-validators';

const forgotPasswordSchema = z.strictObject({ email: required(validators.email) });

export default validateSchema(forgotPasswordSchema);
