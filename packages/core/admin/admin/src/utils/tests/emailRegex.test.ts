import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { EMAIL_REGEX } from '../emailRegex';
import { isEmail } from '../validation';

// The server's pattern, read as text: the admin does not depend on the server code of utils.
const readServerRegex = () => {
  const source = readFileSync(
    path.join(__dirname, '../../../../../utils/src/email-regex.ts'),
    'utf8'
  );
  const literal = source
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('/^'));

  if (!literal) {
    throw new Error('EMAIL_REGEX literal not found in @strapi/utils');
  }

  const lastSlash = literal.lastIndexOf('/');

  return {
    source: literal.slice(1, lastSlash),
    flags: literal.slice(lastSlash + 1).replace(/;$/, ''),
  };
};

// Runs `fn` with a hard time limit and returns how long it took. A backtracking regex is
// synchronous and Jest can't interrupt it, so a regression would hang the job instead of failing.
// The vm timeout stops it mid-match and throws.
const timedWithLimit = (limitMs: number, fn: () => void) => {
  const start = process.hrtime.bigint();
  vm.runInNewContext('fn()', { fn }, { timeout: limitMs });
  return Number(process.hrtime.bigint() - start) / 1e6;
};

describe('isEmail', () => {
  test('uses the same regex as the server', () => {
    const server = readServerRegex();

    expect(EMAIL_REGEX).toBeInstanceOf(RegExp);
    expect(EMAIL_REGEX.source).toBe(server.source);
    expect(EMAIL_REGEX.flags).toBe(server.flags);
  });

  test.each([
    ['a domain made of many short labels', `a@${'a.'.repeat(24)}!`],
    ['an unterminated quoted local part', `"${'x'.repeat(28)}`],
  ])('rejects %s without backtracking', (_, value) => {
    let result = true;
    const duration = timedWithLimit(1000, () => {
      result = isEmail(value);
    });

    expect(result).toBe(false);
    expect(duration).toBeLessThan(100);
  });

  test.each(['user@example.com', 'first.last@sub.example.co.uk', '"john doe"@example.com'])(
    'accepts %s',
    (value) => {
      expect(isEmail(value)).toBe(true);
    }
  );

  test('rejects a domain with consecutive dots', () => {
    expect(isEmail('user@sub..example.com')).toBe(false);
  });

  test('accepts an empty string, the value of an optional field', () => {
    expect(isEmail('')).toBe(true);
  });
});
