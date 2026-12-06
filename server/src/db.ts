import pg from 'pg';
import { env } from './env.js';
import { databaseConfig } from './databaseConfig.js';

const { Pool } = pg;

// In production (Neon), TLS is required. We don't rely on ?sslmode=require
// surviving in the connection string someone copy-pastes into an env var —
// if it gets trimmed, pg would otherwise fail every query with
// "no pg_hba.conf entry". Forcing ssl here makes that impossible regardless
// of what's in the URL. Certificate verification stays enabled; deployments
// with a private CA can provide it through DATABASE_SSL_CA (PEM, with optional
// escaped newlines) rather than disabling server identity checks.

// Not yet connected — pool is created lazily so the server boots without a DB.
export const pool = new Pool(databaseConfig(env.databaseUrl));
