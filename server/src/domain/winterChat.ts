export const WINTER_CHAT_MAX_BODY = 500;

export function validateWinterChatBody(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const body = value.trim();
  return body.length > 0 && body.length <= WINTER_CHAT_MAX_BODY ? body : null;
}
