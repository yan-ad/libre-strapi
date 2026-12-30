import { getService } from '../../../../utils';
import { validateCreateFolder, validateUpdateFolder } from '../folder';

jest.mock('../../../../utils');

const getMessages = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (
      error as { details: { errors: { path: string[]; message: string }[] } }
    ).details.errors.map(({ path, message }) => `${path.join('.')}: ${message}`);
  }

  return [];
};

const TAKEN = 'name: A folder with this name already exists';

describe('folder validation', () => {
  const exists = jest.fn();

  beforeEach(() => {
    // Folders 1 and 2 exist, and hold a folder named "taken"
    exists.mockImplementation(async ({ id, name }) =>
      name === undefined ? id === 1 || id === 2 : name === 'taken'
    );
    jest.mocked(getService).mockReturnValue({ exists } as any);

    global.strapi = {
      db: {
        query: () => ({
          findOne: async ({ where }: { where: { id: number } }) => ({
            name: 'taken',
            path: `/${where.id}`,
          }),
        }),
      },
    } as any;
  });

  it('requires a unique name to create a folder', async () => {
    expect(await getMessages(validateCreateFolder({ name: 'a' }))).toEqual([]);
    expect(await getMessages(validateCreateFolder({ name: 'a', parent: null }))).toEqual([]);
    expect(await getMessages(validateCreateFolder({ name: 'taken' }))).toEqual([TAKEN]);
    expect(await getMessages(validateCreateFolder({}))).toEqual(['name: name is a required field']);
    expect(await getMessages(validateCreateFolder({ name: 1 }))).toHaveLength(1);
    expect(await getMessages(validateCreateFolder(null))).toHaveLength(1);
    expect(await getMessages(validateCreateFolder({ name: 'a', other: 1 }))).toEqual([
      ': this field has unspecified keys: other',
    ]);
  });

  it('checks the current name when a folder moves without a new name', async () => {
    expect(await getMessages(validateUpdateFolder(3)({ parent: 1 }))).toEqual([TAKEN]);
    expect(exists).toHaveBeenCalledWith({ id: { $ne: 3 }, name: 'taken', parent: 1 });
  });

  it('checks the parent', async () => {
    expect(await getMessages(validateUpdateFolder(3)({ name: 'a', parent: 1 }))).toEqual([]);
    expect(await getMessages(validateUpdateFolder(3)({ name: 'a', parent: 9 }))).toEqual([
      'parent: parent folder does not exist',
    ]);
    expect(await getMessages(validateUpdateFolder(1)({ name: 'a', parent: 1 }))).toEqual([
      'parent: folder cannot be moved inside itself',
    ]);
  });
});
