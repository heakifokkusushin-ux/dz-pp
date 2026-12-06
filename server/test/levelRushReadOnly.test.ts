import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  getLivePlayerDzpp: vi.fn(),
}));

vi.mock('../src/db.js', () => ({
  pool: { query: mocks.poolQuery },
}));

vi.mock('../src/repos/dzpp.js', () => ({
  getLivePlayerDzpp: mocks.getLivePlayerDzpp,
}));

import { LEVEL_50_REWARD, getPlayerProgress } from '../src/repos/platform.js';

describe('Level Rush progression reads', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getLivePlayerDzpp.mockResolvedValue(0);
    mocks.poolQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('COALESCE((SELECT SUM(final_dzpp)')) {
        return {
          rows: [{
            dzpp: 4400,
            rounds: 1,
            wins: 1,
            best: 1,
            submissions: 1,
            votes: 1,
          }],
        };
      }
      if (sql.includes("FROM rounds WHERE phase = 'challenge'")) {
        return { rows: [] };
      }
      if (sql.includes('FROM level_rush_winner WHERE id = 1')) {
        return { rows: [{ winner_user_id: 7 }] };
      }
      if (sql.includes('INSERT INTO level_rush_winner')) {
        return { rows: [] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
  });

  it('never claims the reward while reading a level-50 player progression', async () => {
    const progress = await getPlayerProgress(7);

    expect(progress.level).toBe(50);
    expect(progress.level50Reward).toBe(LEVEL_50_REWARD);
    expect(
      mocks.poolQuery.mock.calls.some(([sql]) =>
        String(sql).includes('INSERT INTO level_rush_winner'),
      ),
    ).toBe(false);
  });
});
