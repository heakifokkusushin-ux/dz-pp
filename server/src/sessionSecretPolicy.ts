/** Accept only substantial random-looking session keys in production. */
export function isStrongSessionSecret(secret: string): boolean {
  if (Buffer.byteLength(secret, 'utf8') < 32) return false;
  if (/replace|changeme|change_me|placeholder|example|your_secret|test_secret|password/i.test(secret)) return false;
  // Also reject long strings made by repeating a short token. A 32-byte
  // crypto.randomBytes key encoded as hex/base64 comfortably clears this bar.
  return new Set(secret).size >= 10;
}
