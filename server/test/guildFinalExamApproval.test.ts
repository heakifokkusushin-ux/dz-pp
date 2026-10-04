import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn(), poolQuery: vi.fn() }));
vi.mock('../src/db.js', () => ({ pool: { connect: mocks.connect, query: mocks.poolQuery } }));

import { adminApproveFinalExam } from '../src/services/beatmapHunts.js';

describe('Guild final exam approval concurrency boundary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() });
    mocks.poolQuery.mockResolvedValue({ rows: [] });
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes('guild_placement_exams WHERE user_id')) return { rows: [{ id: 'exam-1', status: 'PENDING_REVIEW', highest_cleared_test: 6 }] };
      if (sql.includes('INSERT INTO dzp_ledger')) return { rows: [{ id: 'ledger-1' }] };
      if (sql.includes('guild_placement_exams')) return { rows: [{ id: 'exam-1', status: 'PENDING_REVIEW', highest_cleared_test: 6 }] };
      return { rows: [] };
    });
  });

  it('locks the exam before issuing the reward or changing its status', async () => {
    await expect(adminApproveFinalExam(99, 7, 'ORICHALCUM', 'approved')).resolves.toBeUndefined();
    const calls = mocks.query.mock.calls.map(([sql]) => String(sql));
    const lockIndex = calls.findIndex((sql) => sql.includes('guild_placement_exams WHERE user_id = $1 FOR UPDATE'));
    expect(lockIndex).toBeGreaterThanOrEqual(0);
    expect(calls[lockIndex]).toContain('FOR UPDATE');
    expect(mocks.query).toHaveBeenCalledWith('COMMIT');
  });

  it('rejects a second approval after the exam is no longer pending', async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes('guild_placement_exams WHERE user_id')) return { rows: [{ id: 'exam-1', status: 'APPROVED', highest_cleared_test: 6 }] };
      return { rows: [] };
    });
    await expect(adminApproveFinalExam(99, 7, 'ORICHALCUM', 'duplicate')).rejects.toThrow('awaiting Guild review');
    expect(mocks.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mocks.query.mock.calls.some(([sql]) => String(sql).includes('guild-exam-final:'))).toBe(false);
  });
});
