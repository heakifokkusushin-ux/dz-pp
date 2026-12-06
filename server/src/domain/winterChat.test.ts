import { describe, expect, it } from 'vitest';
import { WINTER_CHAT_MAX_BODY, validateWinterChatBody } from './winterChat.js';

describe('Winter chat message validation', () => {
  it('trims valid messages', () => {
    expect(validateWinterChatBody('  Good luck everyone  ')).toBe('Good luck everyone');
  });

  it('rejects empty, whitespace-only and non-string messages', () => {
    expect(validateWinterChatBody('')).toBeNull();
    expect(validateWinterChatBody('  \n\t')).toBeNull();
    expect(validateWinterChatBody({ body: 'hello' })).toBeNull();
  });

  it('accepts exactly 500 characters and rejects longer messages', () => {
    expect(validateWinterChatBody('x'.repeat(WINTER_CHAT_MAX_BODY))).toHaveLength(WINTER_CHAT_MAX_BODY);
    expect(validateWinterChatBody('x'.repeat(WINTER_CHAT_MAX_BODY + 1))).toBeNull();
  });
});
