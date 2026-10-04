import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  target: vi.fn(),
  profile: vi.fn(),
  resolve: vi.fn(),
  gate: vi.fn(),
  passed: vi.fn(),
  rank: vi.fn(),
  warning: vi.fn(),
  family: vi.fn(),
  notification: vi.fn(),
}));

vi.mock('../src/db.js', () => ({ pool: { connect: mocks.connect } }));
vi.mock('../src/repos/guild.js', () => ({
  getRankReviewTarget: mocks.target,
  lockGuildProfile: mocks.profile,
  resolveRankReview: mocks.resolve,
  setGuildRank: mocks.rank,
  clearDemotionWarning: mocks.warning,
  clearFamilyGateReset: mocks.family,
  createNotification: mocks.notification,
}));
vi.mock('../src/repos/guildGateTests.js', () => ({ hasPassedGateTest: mocks.passed }));

import { approveGuildRankReview } from '../src/services/guildProgression.js';

describe('Guild rank review lock ordering', () => {
  it('locks the adventurer profile before resolving the review', async () => {
    const db = { query: mocks.query, release: vi.fn() };
    mocks.connect.mockResolvedValue(db);
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SELECT rank, rank_order')) return { rows: [
        { rank: 'ORICHALCUM', rank_order: 7, min_exp: 25000 },
        { rank: 'ADAMANTITE', rank_order: 8, min_exp: 50000 },
      ] };
      return { rows: [{ count: 10, target_count: 10, beat_my_score_count: 10, snipe_score_count: 10, first_count: 10, challenge_count: 10, additional_top3_count: 10, additional_top5_count: 10, legendary_target_wins: 10, unbeaten_target_expiries: 10 }] };
    });
    mocks.target.mockResolvedValue({ id: 'review-1', user_id: 77, requested_rank: 'ADAMANTITE', status: 'PENDING_REVIEW' });
    mocks.profile.mockResolvedValue({ guild_rank: 'ORICHALCUM', guild_exp: 60000, family_gate_reset_at: null, rank_gate_started_at: 'gate-start' });
    mocks.resolve.mockResolvedValue({ id: 'review-1', user_id: 77, requested_rank: 'ADAMANTITE', status: 'APPROVED' });
    mocks.gate.mockResolvedValue({ satisfied: true, reason: 'ok' });
    mocks.passed.mockResolvedValue(true);

    await approveGuildRankReview('review-1', 9, 'approved');

    const targetIndex = mocks.target.mock.invocationCallOrder[0];
    const profileIndex = mocks.profile.mock.invocationCallOrder[0];
    const resolveIndex = mocks.resolve.mock.invocationCallOrder[0];
    expect(targetIndex).toBeLessThan(profileIndex);
    expect(profileIndex).toBeLessThan(resolveIndex);
    expect(mocks.query).toHaveBeenCalledWith('COMMIT');
  });
});
