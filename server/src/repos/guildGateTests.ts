import type { PoolClient } from 'pg';
import { pool } from '../db.js';

export async function listGateTests(db: PoolClient | typeof pool = pool) {
  const { rows } = await db.query('SELECT t.*, d.rank_order, d.min_exp FROM guild_gate_tests t JOIN guild_rank_definitions d ON d.rank = t.target_rank ORDER BY d.rank_order');
  return rows;
}

export async function hasPassedGateTest(userId: number, fromRank: string, targetRank: string, rankStartedAt: Date | string, client: PoolClient) {
  const { rows } = await client.query(`SELECT p.id FROM guild_gate_passes p JOIN guild_gate_tests t
    ON t.target_rank = p.target_rank AND t.revision = p.gate_revision
    WHERE p.user_id = $1 AND p.from_rank = $2 AND p.target_rank = $3 AND p.rank_started_at = $4
      AND t.enabled = true LIMIT 1 FOR SHARE OF t`, [userId, fromRank, targetRank, rankStartedAt]);
  return rows.length > 0;
}
