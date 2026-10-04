import { describe, expect, it } from 'vitest';
import { normalizeGateRequirements, validateGateScore } from '../src/domain/beatmapHunts/gateTests.js';

describe('mandatory rank beatmap gates', () => {
  const now = Date.now();
  const context = { osuId: 55, difficultyId: 99, requirements: { minAccuracy: 98, requiredMods: ['NM'], exactMods: true }, maxCombo: 1000, since: new Date(now - 20000) };
  const score = { userId: 55, beatmapId: 99, ruleset: 'osu', passed: true, endedAt: new Date(now - 1000).toISOString(), mods: '', accuracy: 99, maxCombo: 1000, misses: 0, score: 980000, pp: 200 };
  it('accepts exactly one challenge and one mod requirement', () => {
    expect(normalizeGateRequirements({ minAccuracy: 98, requiredMods: ['NM'] })).toEqual({ minAccuracy: 98, requiredMods: ['NM'], exactMods: true });
  });
  it('rejects missing or multiple challenge requirements', () => {
    expect(() => normalizeGateRequirements({ requiredMods: ['NM'] })).toThrow('exactly one');
    expect(() => normalizeGateRequirements({ minAccuracy: 98, maxMisses: 1, requiredMods: ['NM'] })).toThrow('exactly one');
  });
  it('rejects invalid accuracy, fractional miss limits and NM mixed with other mods', () => {
    expect(() => normalizeGateRequirements({ minAccuracy: 101, requiredMods: ['NM'] })).toThrow('Invalid');
    expect(() => normalizeGateRequirements({ maxMisses: 0.5, requiredMods: ['NM'] })).toThrow('Invalid');
    expect(() => normalizeGateRequirements({ fullCombo: true, requiredMods: ['NM', 'HD'] })).toThrow('cannot be combined');
  });
  it('accepts a verified fresh NM score', () => {
    expect(() => validateGateScore(score, context, now)).not.toThrow();
  });
  it('rejects another player’s score', () => {
    expect(() => validateGateScore({ ...score, userId: 99 }, context, now)).toThrow('belong');
  });
  it('rejects wrong maps, modes, and failed plays', () => {
    for (const change of [{ beatmapId: 98 }, { ruleset: 'mania' }, { passed: false }]) expect(() => validateGateScore({ ...score, ...change }, context, now)).toThrow('osu!standard');
  });
  it('rejects scores before rank entry/configuration, absent timestamps and future timestamps', () => {
    for (const endedAt of [new Date(now - 30000).toISOString(), null, 'invalid', new Date(now + 1000).toISOString()]) expect(() => validateGateScore({ ...score, endedAt }, context, now)).toThrow('after entering');
  });
  it('enforces NM as no mods rather than free mods', () => {
    expect(() => validateGateScore({ ...score, mods: 'HD' }, context, now)).toThrow('No Mods');
  });
  it('enforces exact combinations independently of mod order', () => {
    const modContext = { ...context, requirements: { minAccuracy: 98, requiredMods: ['HD', 'HR'] } };
    expect(() => validateGateScore({ ...score, mods: 'HRHD' }, modContext, now)).not.toThrow();
    expect(() => validateGateScore({ ...score, mods: 'HDHRDT' }, modContext, now)).toThrow('exact');
  });
  it('allows FM while still enforcing the challenge', () => {
    const modContext = { ...context, requirements: { minAccuracy: 98, requiredMods: ['FM'] } };
    expect(() => validateGateScore({ ...score, mods: 'HDHR' }, modContext, now)).not.toThrow();
    expect(() => validateGateScore({ ...score, accuracy: 95 }, modContext, now)).toThrow('Accuracy');
  });
  it('requires the map maximum combo, not only zero misses, for Full Combo', () => {
    const comboContext = { ...context, requirements: { fullCombo: true, requiredMods: ['NM'] } };
    expect(() => validateGateScore({ ...score, maxCombo: 700 }, comboContext, now)).toThrow('full combo');
  });
});
