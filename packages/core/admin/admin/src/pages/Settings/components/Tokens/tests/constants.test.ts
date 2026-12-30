import { toFormikValidate } from '../../../../../utils/validation';
import { apiTokenInformationSchema } from '../constants';

const REQUIRED = 'components.Input.error.validation.required';

const getErrors = toFormikValidate(apiTokenInformationSchema);

describe('apiTokenInformationSchema', () => {
  // The select and the API give the lifespan as a string
  it.each([null, 0, '0', 604800000, '604800000'])('accepts the lifespan %j', async (lifespan) => {
    await expect(getErrors({ name: 'token', lifespan })).resolves.toEqual({});
  });

  it.each([undefined, ''])('requires a lifespan, not %j', async (lifespan) => {
    await expect(getErrors({ name: 'token', lifespan })).resolves.toEqual({ lifespan: REQUIRED });
  });

  it('requires a name and a lifespan', async () => {
    await expect(getErrors({})).resolves.toEqual({ name: REQUIRED, lifespan: REQUIRED });
  });
});
