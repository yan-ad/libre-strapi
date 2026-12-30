import schema from '../utils/schema';

/**
 * Mock the cropper import to avoid having an error
 */
jest.mock('cropperjs/dist/cropper.css?raw', () => '', {
  virtual: true,
});

describe('schema', () => {
  it('should failed to validate', () => {
    expect(() =>
      schema.parse({
        email_confirmation: true,
        email_confirmation_redirection: '',
        email_reset_password: null,
      })
    ).toThrow();
  });

  it('should success to validate', () => {
    expect(() =>
      schema.parse({
        email_confirmation: true,
        email_confirmation_redirection: 'http://example.com/redirection',
        email_reset_password: null,
      })
    ).not.toThrow();

    expect(() =>
      schema.parse({
        email_confirmation: true,
        email_confirmation_redirection: 'https://example.com/redirection',
        email_reset_password: null,
      })
    ).not.toThrow();

    expect(() =>
      schema.parse({
        email_confirmation: true,
        email_confirmation_redirection: 'some://link',
        email_reset_password: null,
      })
    ).not.toThrow();

    expect(() =>
      schema.parse({
        email_confirmation: true,
        email_confirmation_redirection: 'market://details?id=com.example.com',
        email_reset_password: null,
      })
    ).not.toThrow();
  });

  it('should only check the redirection when the confirmation is enabled', () => {
    const redirection = { email_confirmation_redirection: 'not-a-url' };

    expect(schema.safeParse({ email_confirmation: true, ...redirection }).success).toBe(false);
    expect(schema.safeParse({ email_confirmation: true }).success).toBe(false);
    expect(schema.safeParse({ email_confirmation: false, ...redirection }).success).toBe(true);
    expect(schema.safeParse({}).success).toBe(true);
  });

  it('should keep the other settings', () => {
    const settings = { email_confirmation: false, unique_email: true };

    expect(schema.parse(settings)).toEqual(settings);
  });
});
