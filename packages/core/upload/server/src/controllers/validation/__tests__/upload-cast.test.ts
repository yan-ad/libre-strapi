import {
  validateBulkUpdateBody,
  validateUploadBody as validateAdminUploadBody,
} from '../admin/upload';
import { validateUploadBody as validateContentApiUploadBody } from '../content-api/upload';

describe.each([
  ['admin', validateAdminUploadBody],
  ['content-api', validateContentApiUploadBody],
])('%s upload validation — casts of multipart values', (_name, validateUploadBody) => {
  it('sets a missing file info and focal point', async () => {
    await expect(validateUploadBody({})).resolves.toEqual({ fileInfo: { focalPoint: null } });
    await expect(validateUploadBody()).resolves.toEqual({ fileInfo: { focalPoint: null } });
    await expect(validateUploadBody({}, true)).resolves.toEqual({});
  });

  it('parses JSON and casts text and numbers', async () => {
    const fileInfo = { name: 1, caption: null, focalPoint: '{"x":"10","y":20}' };
    const expected = { name: '1', caption: null, focalPoint: { x: 10, y: 20 } };

    await expect(validateUploadBody({ fileInfo })).resolves.toEqual({ fileInfo: expected });
    await expect(validateUploadBody({ fileInfo: JSON.stringify(fileInfo) })).resolves.toEqual({
      fileInfo: expected,
    });
    await expect(
      validateUploadBody({ fileInfo: JSON.stringify([fileInfo]) }, true)
    ).resolves.toEqual({ fileInfo: [expected] });
  });

  it('shows the value that was sent when it cannot be cast', async () => {
    await expect(
      validateUploadBody({ fileInfo: { focalPoint: { x: 'abc', y: 0 } } })
    ).rejects.toThrow(
      'fileInfo.focalPoint.x must be a `number` type, but the final value was: `NaN` (cast from the value `"abc"`).'
    );
    await expect(validateUploadBody({ fileInfo: 'abc' })).rejects.toThrow(
      'fileInfo must be a `object` type, but the final value was: `null` (cast from the value `"abc"`).'
    );
    await expect(
      validateUploadBody({ fileInfo: { focalPoint: { x: '101', y: 0 } } })
    ).rejects.toThrow('fileInfo.focalPoint.x must be less than or equal to 100');
  });
});

describe('bulk update validation', () => {
  it('does not cast the values', async () => {
    const update = (fileInfo: unknown) => ({ updates: [{ id: 1, fileInfo }] });

    await expect(validateBulkUpdateBody(update({ name: 'a' }))).resolves.toEqual(
      update({ name: 'a' })
    );
    await expect(validateBulkUpdateBody(update({ name: 1 }))).rejects.toThrow();
    await expect(validateBulkUpdateBody(update(undefined))).rejects.toThrow();
    await expect(validateBulkUpdateBody({ updates: [] })).rejects.toThrow();
  });
});
