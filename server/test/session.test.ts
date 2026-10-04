import { describe, expect, it } from 'vitest';
import { readSessionClaims } from '../src/session.js';

function requestWithCookie(cookie: string) {
  return { headers: { cookie } } as never;
}

describe('session cookie parsing', () => {
  it('treats malformed percent-encoding as an invalid session instead of throwing', () => {
    expect(() => readSessionClaims(requestWithCookie('osudz_session=%'))).not.toThrow();
    expect(readSessionClaims(requestWithCookie('osudz_session=%'))).toBeNull();
  });
});
