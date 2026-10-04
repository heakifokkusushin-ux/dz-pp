import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn(), fetchScore: vi.fn(), recent: vi.fn(), notify: vi.fn() }));
vi.mock('../src/db.js', () => ({ pool: { query: mocks.query, connect: mocks.connect } }));
vi.mock('../src/services/osu.js', () => ({ fetchScoreById: mocks.fetchScore, fetchUserRecentScoresForDifficulty: mocks.recent }));
vi.mock('../src/services/guildNotifications.js', () => ({ notify: mocks.notify }));
import { GuildWarRuleError, getActiveWar, importWarQuestScore, normalizeWarChallengeRequirements, parseWarScoreId, validateWarScore, warModsMatch } from '../src/services/guildWar.js';

describe('validated Throne Quest imports', () => {
  const now = Date.now();
  const cycle = { id: 'war-1', status: 'ACTIVE', starts_at: new Date(now - 12 * 86400000).toISOString(), ends_at: new Date(now + 8 * 86400000).toISOString() };
  const member = { osu_id: 55, country_code: 'DZ', kingdom: 'SORCERER_KINGDOM', travel_destination: null, summoned_at: null, summons_expires_at: null };
  const quest = { id: 'quest-1', beatmap_id: 99, difficulty_id: 99, mod_requirement: 'NM', challenge_requirement: { minAccuracy: 98 } };
  const score = { osuScoreId: 123, userId: 55, beatmapId: 99, ruleset: 'osu', passed: true, mods: '', score: 900000, accuracy: 99, maxCombo: 1000, misses: 0, pp: 200, endedAt: new Date(now - 10000).toISOString() } as Parameters<typeof validateWarScore>[0];
  const context = { osuId: 55, beatmapId: 99, modRequirement: 'NM', startsAt: cycle.starts_at, endsAt: cycle.ends_at };
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT id, starts_at')) return { rows: [cycle] };
      if (sql.includes('SELECT u.osu_id')) return { rows: [member] };
      if (sql.includes('SELECT q.id,m.difficulty_id')) return { rows: [quest] };
      return { rows: [] };
    });
    mocks.fetchScore.mockResolvedValue(score);
  });
  it('only parses positive IDs or official osu! score links', () => {
    expect(parseWarScoreId('123')).toBe(123);
    expect(parseWarScoreId('https://osu.ppy.sh/scores/osu/123')).toBe(123);
    expect(parseWarScoreId('https://evil.example/scores/123')).toBeNull();
    expect(parseWarScoreId('0')).toBeNull();
    expect(parseWarScoreId('999999999999999999999')).toBeNull();
  });
  it('enforces NM rather than silently treating it as Free Mods', () => {
    expect(warModsMatch('', 'NM')).toBe(true);
    expect(warModsMatch('HD', 'NM')).toBe(false);
    expect(warModsMatch('HDHR', 'FM')).toBe(true);
    expect(warModsMatch('HRHD', 'HD/HR')).toBe(true);
  });
  it.each([
    { userId: 77 }, { beatmapId: 88 }, { ruleset: 'mania' }, { passed: false }, { mods: 'HD' },
    { endedAt: null }, { endedAt: new Date(now - 30 * 86400000).toISOString() }, { endedAt: new Date(now + 86400000).toISOString() },
  ])('rejects invalid ownership, map, mode, mods and timestamps: %j', (change) => {
    expect(() => validateWarScore({ ...score, ...change }, context, now)).toThrow(GuildWarRuleError);
  });
  it('accepts an authentic matching score during the cycle', () => {
    expect(() => validateWarScore(score, context, now)).not.toThrow();
  });
  it('normalizes and validates configurable VIP score contracts', () => {
    expect(normalizeWarChallengeRequirements({ minAccuracy: 98, minCombo: 1200, maxMisses: 2, minScore: 900000, minPp: 250.5, fullCombo: true }))
      .toEqual({ minAccuracy: 98, minCombo: 1200, maxMisses: 2, minScore: 900000, minPp: 250.5, fullCombo: true });
    expect(() => normalizeWarChallengeRequirements({ minAccuracy: 101 })).toThrow('minAccuracy');
    expect(() => normalizeWarChallengeRequirements({ maxMisses: 1.5 })).toThrow('maxMisses');
    expect(() => normalizeWarChallengeRequirements({ fullCombo: 'yes' })).toThrow('fullCombo');
  });
  it('refuses a completed war before contacting osu!', async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ ...cycle, status: 'COMPLETED' }] });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).rejects.toThrow('active Mascara');
    expect(mocks.fetchScore).not.toHaveBeenCalled();
  });
  it('refuses spectators and non-Algerian accounts', async () => {
    mocks.query.mockResolvedValueOnce({ rows: [cycle] }).mockResolvedValueOnce({ rows: [] });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).rejects.toThrow('registered Algerian');
    mocks.query.mockResolvedValueOnce({ rows: [cycle] }).mockResolvedValueOnce({ rows: [{ ...member, country_code: 'FR' }] });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).rejects.toThrow('registered Algerian');
    expect(mocks.fetchScore).not.toHaveBeenCalled();
  });
  it('requires E-Rantel presence or a valid summons', async () => {
    mocks.query.mockResolvedValueOnce({ rows: [cycle] }).mockResolvedValueOnce({ rows: [{ ...member, kingdom: 'RE_ESTIZE' }] });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).rejects.toThrow('War Summons');
    expect(mocks.fetchScore).not.toHaveBeenCalled();
  });
  it('rolls back when a war closes while fetching the external score', async () => {
    const transactionQuery = vi.fn().mockImplementation(async (sql: string) => sql.includes('SELECT id, starts_at') ? { rows: [{ ...cycle, status: 'COMPLETED' }] } : { rows: [] });
    const release = vi.fn(); mocks.connect.mockResolvedValue({ query: transactionQuery, release });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).rejects.toThrow('active Mascara');
    expect(transactionQuery).toHaveBeenCalledWith('ROLLBACK');
    expect(transactionQuery.mock.calls.some(([sql]) => sql.includes('INSERT INTO guild_war_attempts'))).toBe(false);
    expect(release).toHaveBeenCalled();
  });
  it('stores verified scores transactionally with a best-qualified-record guard', async () => {
    const release = vi.fn(); mocks.connect.mockResolvedValue({ query: mocks.query, release });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).resolves.toMatchObject({ ok: true, category: 'QUALIFIED' });
    expect(mocks.fetchScore).toHaveBeenCalledWith(123);
    const insert = mocks.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO guild_war_attempts'));
    expect(insert?.[0]).toContain("guild_war_attempts.category='ATTEMPT' AND EXCLUDED.category='QUALIFIED'");
    expect(insert?.[0]).toContain('EXCLUDED.score,EXCLUDED.accuracy,EXCLUDED.max_combo');
    expect(mocks.query).toHaveBeenCalledWith('COMMIT');
    expect(release).toHaveBeenCalled();
  });

  it('finalizes a completed war once and creates the champion supporter reward', async () => {
    const completed = { ...cycle, status: 'MASCARA' };
    const updated = { ...cycle, status: 'COMPLETED', completed_at: new Date().toISOString() };
    const reward = { id: 'reward-1', cycle_id: 'war-1', user_id: 7, supporter_months: 1, status: 'PENDING' };
    const transactionQuery = vi.fn().mockImplementation(async (sql: string) => {
      if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [] };
      if (sql.includes('SELECT id FROM guild_war_cycles')) return { rows: [{ id: 'war-1' }] };
      if (sql.includes('UPDATE guild_war_cycles')) return { rows: [updated] };
      if (sql.includes('SELECT p.user_id')) return { rows: [{ user_id: 7, total_war_score: 10500 }] };
      if (sql.includes('INSERT INTO guild_war_champion_rewards')) return { rows: [reward] };
      return { rows: [] };
    });
    mocks.query.mockResolvedValueOnce({ rows: [completed] });
    mocks.connect.mockResolvedValueOnce({ query: transactionQuery, release: vi.fn() });

    const result = await getActiveWar(new Date(Date.parse(cycle.ends_at) + 1000));

    expect(result).toMatchObject({ id: 'war-1', phase: 'COMPLETED', status: 'COMPLETED' });
    expect(transactionQuery.mock.calls.some(([sql]) => sql.includes('INSERT INTO guild_war_champion_rewards'))).toBe(true);
    expect(mocks.notify).toHaveBeenCalledWith(expect.anything(), 7, 'WAR_CHAMPION_REWARD', expect.stringContaining('pending'), expect.objectContaining({ rewardId: 'reward-1' }));
  });
  it('rolls back a forged owner without writing a war attempt', async () => {
    const release = vi.fn(); mocks.connect.mockResolvedValue({ query: mocks.query, release });
    mocks.fetchScore.mockResolvedValue({ ...score, userId: 77 });
    await expect(importWarQuestScore('war-1', 'quest-1', 1, '123')).rejects.toThrow('your osu! account');
    expect(mocks.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mocks.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO guild_war_attempts'))).toBe(false);
  });
});
