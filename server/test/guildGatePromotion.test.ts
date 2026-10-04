import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn(), profile: vi.fn(), pass: vi.fn(), rank: vi.fn(), warning: vi.fn(), family: vi.fn(), notification: vi.fn() }));
vi.mock('../src/db.js', () => ({ pool: {} }));
vi.mock('../src/repos/guildGateTests.js', () => ({ hasPassedGateTest: mocks.pass }));
vi.mock('../src/repos/guild.js', () => ({ lockGuildProfile: mocks.profile, setGuildRank: mocks.rank, clearDemotionWarning: mocks.warning, clearFamilyGateReset: mocks.family, createNotification: mocks.notification }));
import { maybePromoteGuildPlayer } from '../src/services/guildProgression.js';

describe('promotion cannot bypass beatmap gates', () => {
  let profile: { guild_rank: string; guild_exp: number; rank_gate_started_at: string; family_gate_reset_at: null };
  beforeEach(() => {
    vi.resetAllMocks();
    profile = { guild_rank: 'PLATINUM', guild_exp: 100000, rank_gate_started_at: 'old-epoch', family_gate_reset_at: null };
    mocks.profile.mockImplementation(async () => ({ ...profile }));
    mocks.rank.mockImplementation(async (_userId, rank) => { profile.guild_rank = rank; profile.rank_gate_started_at = 'new-epoch'; });
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SELECT rank, rank_order')) return { rows: [{ rank: 'PLATINUM', rank_order: 5, min_exp: 6000 }, { rank: 'MITHRIL', rank_order: 6, min_exp: 12000 }, { rank: 'ORICHALCUM', rank_order: 7, min_exp: 25000 }] };
      return { rows: [{ count: 10, target_count: 10, beat_my_score_count: 10, snipe_score_count: 10, first_count: 10, challenge_count: 10, additional_top3_count: 10, additional_top5_count: 10 }] };
    });
  });
  it('does not promote on EXP and achievements without a current beatmap pass', async () => {
    mocks.pass.mockResolvedValue(false);
    expect(await maybePromoteGuildPlayer(55, { query: mocks.query } as any)).toBe('PLATINUM');
    expect(mocks.rank).not.toHaveBeenCalled();
    expect(mocks.pass).toHaveBeenCalledWith(55, 'PLATINUM', 'MITHRIL', 'old-epoch', expect.anything());
  });
  it('consumes only one adjacent gate and cannot skip the next rank even with abundant EXP', async () => {
    mocks.pass.mockResolvedValueOnce(true).mockResolvedValue(false);
    expect(await maybePromoteGuildPlayer(55, { query: mocks.query } as any)).toBe('MITHRIL');
    expect(mocks.rank).toHaveBeenCalledTimes(1);
    expect(mocks.pass).toHaveBeenLastCalledWith(55, 'MITHRIL', 'ORICHALCUM', 'new-epoch', expect.anything());
    expect(mocks.notification).toHaveBeenCalledWith(55, 'GUILD_RANK_ADJUSTED', expect.any(String), expect.any(String), expect.objectContaining({ newRank: 'MITHRIL' }), expect.anything());
  });
});
