import type { PoolConfig } from "pg"

/** URL SSL parameters must not override the production certificate policy. */
export function databaseConfig(
  connectionString: string,
  settings = process.env,
): PoolConfig {
  const url = new URL(connectionString)
  const requireTls =
    settings.NODE_ENV === "production" || settings.DATABASE_SSL === "true"
  if (!requireTls) return { connectionString }
  for (const key of [...url.searchParams.keys()]) {
    if (
      key.toLowerCase().startsWith("ssl") ||
      key.toLowerCase() === "uselibpqcompat"
    ) {
      url.searchParams.delete(key)
    }
  }
  const ca = settings.DATABASE_SSL_CA?.replace(/\\n/g, "\n").trim()
  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
  }
}
