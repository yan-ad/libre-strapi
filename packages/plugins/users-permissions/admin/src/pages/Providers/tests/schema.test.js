import forms from '../utils/forms';

const { providers, providersWithSubdomain } = forms;

/**
 * Mock the cropper import to avoid having an error
 */
jest.mock('cropperjs/dist/cropper.css?raw', () => '', {
  virtual: true,
});

describe('schema without subdomain', () => {
  it('should fail to validate', () => {
    const invalidCallbacks = [
      'http:/example.com/callback',
      'example.com/callback',
      'example',
      'example.com',
    ];

    invalidCallbacks.forEach((callback) => {
      expect(() =>
        providers.schema.parse({
          enabled: true,
          key: 'example-key',
          secret: 'example-secret',
          callback,
        })
      ).toThrow();
    });

    expect(() =>
      providers.schema.parse({
        enabled: true,
        key: '',
        secret: '',
        callback: '',
      })
    ).toThrow();
  });

  it('should successfully validate', () => {
    const validCallbacks = [
      'http://example.com/callback',
      'https://example.com/callback',
      'http://localhost/callback',
      'http://127.0.0.1:8080/callback',
      'https://example.com:443/callback?param=value',
      'http://example.com/callback#fragment',
      'https://sub.example.com/path/to/callback',
      'http://example.com/callback?param1=value1&param2=value2',
      'http://localhost:1337/api/auth/example-provider/callback',
      'some://link',
    ];

    validCallbacks.forEach((callback) => {
      expect(() =>
        providers.schema.parse({
          enabled: true,
          key: 'example-key',
          secret: 'example-secret',
          callback,
        })
      ).not.toThrow();
    });

    expect(() =>
      providers.schema.parse({
        enabled: false,
        key: '',
        secret: '',
        callback: '',
      })
    ).not.toThrow();
  });
});

describe('schema with subdomain', () => {
  it('should fail to validate', () => {
    const invalidSubdomains = [
      'http://example.com',
      'https://example.com',
      ' example.com',
      'example.com ',
      'exam ple.com',
      '.example.com',
    ];

    invalidSubdomains.forEach((subdomain) => {
      expect(() =>
        providersWithSubdomain.schema.parse({
          enabled: true,
          key: 'example-key',
          secret: 'example-secret',
          subdomain,
          callback: 'http://example.com/callback',
        })
      ).toThrow();
    });

    expect(() =>
      providersWithSubdomain.schema.parse({
        enabled: true,
        key: '',
        secret: '',
        subdomain: '',
        callback: '',
      })
    ).toThrow();
  });

  it('should successfully validate', () => {
    const validSubdomains = [
      'example.com',
      'sub.example.com',
      'example-domain.com',
      'example123.co.io',
      'localhost',
      'sub-subdomain.example-domain.co.io',
      'sub.example-domain.com/example',
    ];

    validSubdomains.forEach((subdomain) => {
      expect(() =>
        providersWithSubdomain.schema.parse({
          enabled: true,
          key: 'example-key',
          secret: 'example-secret',
          subdomain,
          callback: 'http://example.com/callback',
        })
      ).not.toThrow();
    });

    expect(() =>
      providersWithSubdomain.schema.parse({
        enabled: false,
        key: '',
        secret: '',
        subdomain: '',
        callback: '',
      })
    ).not.toThrow();
  });
});

describe('errors', () => {
  const getErrors = (schema, values) =>
    schema
      .safeParse(values)
      .error.issues.map(({ path, message }) => [path.join('.'), message.split('.').pop()]);

  it('requires every field of an enabled provider, also when one is missing', () => {
    expect(getErrors(providersWithSubdomain.schema, { enabled: true, key: '' })).toEqual([
      ['key', 'required'],
      ['secret', 'required'],
      ['subdomain', 'required'],
      ['callback', 'required'],
    ]);
    expect(getErrors(providers.schema, {})).toEqual([['enabled', 'required']]);
  });

  it('reports a callback that is not a URL', () => {
    const values = { enabled: true, key: 'a', secret: 'b', callback: 'example' };

    expect(getErrors(providers.schema, values)).toEqual([['callback', 'regex']]);
  });
});
