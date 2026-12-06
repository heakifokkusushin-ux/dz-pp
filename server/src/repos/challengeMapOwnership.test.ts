import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock('../db.js', () => ({
  pool: { connect: mocks.connect, query: vi.fn() },
}));

import { transferChallengeMap } from './challengeMapOwnership.js';

describe('challenge-map ownership transfer identity', () => {
  beforeEach(() => vi.resetAllMocks());

  it('mutates ownership using the already-resolved stable local user id, never a username lookup', async () => {
    const query = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
      if (sql.includes('FROM round_dzpp_maps')) return { rows: [{ user_id: 7 }], rowCount: 1 };
      if (sql.includes('FROM challenge_map_ownership')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO challenge_map_ownership')) return { rows: [], rowCount: 1 };
      if (sql.includes('FROM users')) throw new Error(`Username lookup must not occur: ${sql}`);
      throw new Error(`Unexpected query: ${sql} ${JSON.stringify(params)}`);
    });
    mocks.connect.mockResolvedValue({ query, release: vi.fn() });

    await transferChallengeMap(7, 3, 9, 42);

    const recipientInsert = query.mock.calls
      .filter(([sql]) => String(sql).includes('INSERT INTO challenge_map_ownership'))
      .at(-1);
    expect(recipientInsert?.[1]).toEqual([3, 9, 42]);
  });
});
