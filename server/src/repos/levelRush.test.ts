import type { PoolClient } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import {
  CHALLENGE_WIN_LEVELS,
  DZPP_PER_LEVEL,
  LEVEL_50_REWARD_LEVEL,
  claimLevelRushWinner,
} from './levelRush.js';

function clientWithRows(rows: Array<{ winner_user_id: number }>) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => ({ rows }));
  return {
    client: { query } as unknown as PoolClient,
    query,
  };
}

describe('Level Rush winner settlement', () => {
  it('claims from finalized DZPP state with a concurrency-safe singleton insert', async () => {
    const { client, query } = clientWithRows([{ winner_user_id: 7 }]);

    await expect(claimLevelRushWinner(client)).resolves.toBe(7);

    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0];
    expect(String(sql)).toContain('FROM round_dzpp');
    expect(String(sql)).toContain('FROM round_dzpp_maps');
    expect(String(sql)).toContain('INSERT INTO level_rush_winner');
    expect(String(sql)).toContain('ON CONFLICT (id) DO NOTHING');
    expect(String(sql)).toContain('ORDER BY level DESC, dzpp DESC, challenge_wins DESC, user_id ASC');
    expect(params).toEqual([
      DZPP_PER_LEVEL,
      CHALLENGE_WIN_LEVELS,
      LEVEL_50_REWARD_LEVEL,
    ]);
  });

  it('is a no-op after another settlement already claimed the singleton winner', async () => {
    const { client } = clientWithRows([]);

    await expect(claimLevelRushWinner(client)).resolves.toBeNull();
  });
});
