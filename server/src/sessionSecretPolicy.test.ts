import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isStrongSessionSecret } from './sessionSecretPolicy.js';

describe('production session secret', () => {
  it('accepts keys generated with cryptographic randomness', () => {
    expect(isStrongSessionSecret(randomBytes(32).toString('hex'))).toBe(true);
    expect(isStrongSessionSecret(randomBytes(32).toString('base64'))).toBe(true);
  });

  it('rejects placeholders, short keys, and repeated characters', () => {
    expect(isStrongSessionSecret('replace_with_a_long_random_secret')).toBe(false);
    expect(isStrongSessionSecret('tiny')).toBe(false);
    expect(isStrongSessionSecret('a'.repeat(80))).toBe(false);
    expect(isStrongSessionSecret('abc123'.repeat(10))).toBe(false);
  });
});
