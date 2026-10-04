import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn(), read: vi.fn(), connect: vi.fn(), release: vi.fn(), fetch: vi.fn(), beatmap: vi.fn(), progression: vi.fn(), promote: vi.fn() }));
vi.mock('../src/db.js', () => ({ pool: { query: mocks.read, connect: mocks.connect } }));
vi.mock('../src/services/osu.js', () => ({ fetchScoreById: mocks.fetch, fetchBeatmapAnyStatus: mocks.beatmap }));
vi.mock('../src/services/guildProgression.js', () => ({ gateForRank: mocks.progression, maybePromoteGuildPlayer: mocks.promote }));
import { configureGateTest, importGateTestScore } from '../src/services/guildGateTests.js';

describe('transactional Gate Test imports and configuration', () => {
  const now = Date.now();
  const gate = { target_rank: 'MITHRIL', difficulty_id: 99, requirements: { minAccuracy: 98, requiredMods: ['NM'] }, enabled: true, revision: 2, max_combo: 1000, min_exp: 12000, updated_at: new Date(now - 20000) };
  const profile = { user_id: 55, osu_id: 55, country_code: 'DZ', guild_rank: 'PLATINUM', guild_exp: 12500, registration_status: 'ACTIVE', onboarding_completed: true, travel_destination: null, rank_gate_started_at: new Date(now - 30000), family_gate_reset_at: null };
  let freshGate: typeof gate;
  let freshProfile: typeof profile;
  beforeEach(() => {
    vi.resetAllMocks(); freshGate = { ...gate }; freshProfile = { ...profile };
    mocks.connect.mockResolvedValue({ query: mocks.query, release: mocks.release });
    mocks.progression.mockResolvedValue({ satisfied: true, reason: 'Achievements complete' });
    mocks.promote.mockResolvedValue('MITHRIL');
    mocks.fetch.mockResolvedValue({ osuScoreId: 123, userId: 55, beatmapId: 99, ruleset: 'osu', passed: true, endedAt: new Date(now - 1000).toISOString(), mods: '', accuracy: 99, maxCombo: 1000, misses: 0, score: 980000, pp: 200 });
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SELECT * FROM user_guild_profiles')) return { rows: [profile] };
      if (sql.startsWith('SELECT p.*, u.osu_id')) return { rows: [freshProfile] };
      if (sql.startsWith('SELECT t.*, d.rank_order')) return { rows: [gate] };
      if (sql.startsWith('SELECT t.*, d.min_exp')) return { rows: [freshGate] };
      if (sql.startsWith('INSERT INTO guild_gate_passes')) return { rows: [{ id: 'pass' }] };
      return { rows: [] };
    });
  });
  it('records a verified gate pass and promotes inside one transaction without crediting currency', async () => {
    expect(await importGateTestScore(55, '123')).toEqual({ ok: true, rank: 'MITHRIL', reviewPending: false });
    expect(mocks.query).toHaveBeenCalledWith('BEGIN');
    expect(mocks.query).toHaveBeenCalledWith('COMMIT');
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining('FOR SHARE OF t'), ['MITHRIL']);
    expect(mocks.query.mock.calls.some(([sql]) => sql.includes('dzp_ledger'))).toBe(false);
  });
  it('rechecks rank and country after the external osu! fetch', async () => {
    freshProfile.country_code = 'US';
    await expect(importGateTestScore(55, '123')).rejects.toThrow('eligibility');
    expect(mocks.promote).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledWith('ROLLBACK');
  });
  it('rejects a gate revision changed while a score was being fetched', async () => {
    freshGate.revision = 3;
    await expect(importGateTestScore(55, '123')).rejects.toThrow('current published');
    expect(mocks.promote).not.toHaveBeenCalled();
  });
  it('rejects missing EXP or unsatisfied hunt achievements', async () => {
    freshProfile.guild_exp = 100;
    await expect(importGateTestScore(55, '123')).rejects.toThrow('EXP threshold');
    freshProfile.guild_exp = 12500;
    mocks.progression.mockResolvedValue({ satisfied: false, reason: '0/3 Elite hunts' });
    await expect(importGateTestScore(55, '123')).rejects.toThrow('0/3 Elite');
  });
  it('rolls back a duplicate pass and does not promote again', async () => {
    const handler = mocks.query.getMockImplementation()!;
    mocks.query.mockImplementation(async (sql, parameters) => sql.startsWith('INSERT INTO guild_gate_passes') ? { rows: [] } : handler(sql, parameters));
    await expect(importGateTestScore(55, '123')).rejects.toThrow('already passed');
    expect(mocks.promote).not.toHaveBeenCalled();
  });
  it('rejects invalid score IDs before any fetch', async () => {
    await expect(importGateTestScore(55, 'https://other-site.com/scores/123')).rejects.toThrow('valid osu!');
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it('validates administrator maps and increments the configuration revision', async () => {
    mocks.beatmap.mockResolvedValue({ modeInt: 0, artist: 'Artist', title: 'Trial', difficultyName: 'Expert', maxCombo: 1000 });
    await configureGateTest(1, 'MITHRIL', { difficultyId: 99, enabled: true, requirements: { fullCombo: true, requiredMods: ['NM'] } });
    expect(mocks.read).toHaveBeenCalledWith(expect.stringContaining('revision = revision + 1'), expect.arrayContaining(['MITHRIL', 99, true, 1]));
    mocks.beatmap.mockResolvedValue({ modeInt: 3 });
    await expect(configureGateTest(1, 'MITHRIL', { difficultyId: 99, requirements: { minAccuracy: 98, requiredMods: ['NM'] } })).rejects.toThrow('osu!standard');
  });
});
