import { schemas, validateSchema, z } from '@strapi/utils';
import validators, { required } from '../common-validators';

const resetPasswordSchema = z.strictObject({
  resetPasswordToken: schemas.requiredString(),
  password: required(validators.password),
});

export default validateSchema(resetPasswordSchema);
