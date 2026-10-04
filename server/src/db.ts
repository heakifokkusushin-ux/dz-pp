import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

// In production (Neon), TLS is required. We don't rely on ?sslmode=require
// surviving in the connection string someone copy-pastes into an env var —
// if it gets trimmed, pg would otherwise fail every query with
// "no pg_hba.conf entry". Forcing ssl here makes that impossible regardless
// of what's in the URL. rejectUnauthorized: false matches Neon's setup
// (their cert chain isn't in Node's default trust store in some environments).
const isProduction = process.env.NODE_ENV === 'production';
const useSsl = isProduction || process.env.DATABASE_SSL === 'true';

// Not yet connected — pool is created lazily so the server boots without a DB.
export const pool = new Pool({
  connectionString: env.databaseUrl,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});
