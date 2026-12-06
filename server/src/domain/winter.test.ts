import { describe, expect, it } from 'vitest';
import {
  compareWinterPlays,
  validateWinterModRequirement,
  validateWinterRequirements,
  winterAlgiersInstant,
  winterDayDate,
  winterPlayQualifies,
  type WinterPlay,
} from './winter.js';

const play = (overrides: Partial<WinterPlay> = {}): WinterPlay => ({
  score: 850_000,
  accuracy: 98.5,
  misses: 2,
  maxCombo: 420,
  mods: 'HD',
  ...overrides,
});

describe('osu!Winter requirements', () => {
  it('combines a mod requirement, accuracy, miss limit, and leaderboard ordering', () => {
    const requirements = validateWinterRequirements({
      challengeRequirement: 'Lowest Miss Count',
      minAccuracy: 98,
      maxMisses: 3,
    });
    expect(requirements).not.toBeNull();
    expect(winterPlayQualifies(play(), requirements!, 'HD', 500)).toBe(true);
    expect(winterPlayQualifies(play({ accuracy: 97.99 }), requirements!, 'HD', 500)).toBe(false);
    expect(winterPlayQualifies(play({ misses: 4 }), requirements!, 'HD', 500)).toBe(false);
    expect(compareWinterPlays(play({ misses: 1 }), play({ misses: 2 }), requirements!.challengeRequirement)).toBeLessThan(0);
  });

  it('supports additional required and forbidden mods together', () => {
    const requirements = validateWinterRequirements({ requiredMods: ['HR'], forbiddenMods: ['EZ'] });
    expect(winterPlayQualifies(play({ mods: 'HDHR' }), requirements!, 'HD', 500)).toBe(true);
    expect(winterPlayQualifies(play({ mods: 'HD' }), requirements!, 'HD', 500)).toBe(false);
    expect(winterPlayQualifies(play({ mods: 'HDHREZ' }), requirements!, 'HD', 500)).toBe(false);
    const freeMod = validateWinterRequirements({ requiredMods: ['HR'], forbiddenMods: ['EZ'] });
    expect(winterPlayQualifies(play({ mods: 'HRDT' }), freeMod!, 'FM', 500)).toBe(true);
  });

  it('treats NM as no mods and rejects unknown mod-requirement syntax', () => {
    const requirements = validateWinterRequirements({});
    expect(winterPlayQualifies(play({ mods: 'NM' }), requirements!, 'NM', 500)).toBe(true);
    expect(winterPlayQualifies(play({ mods: 'HD' }), requirements!, 'NM', 500)).toBe(false);
    expect(validateWinterModRequirement('HDT')).toBeNull();
  });

  it('enforces Full Combo by zero misses and exact beatmap maximum combo', () => {
    const requirements = validateWinterRequirements({ fullCombo: true, minAccuracy: 95 });
    expect(winterPlayQualifies(play({ misses: 0, maxCombo: 500 }), requirements!, 'HD', 500)).toBe(true);
    expect(winterPlayQualifies(play({ misses: 0, maxCombo: 499 }), requirements!, 'HD', 500)).toBe(false);
    expect(winterPlayQualifies(play({ misses: 1, maxCombo: 500 }), requirements!, 'HD', 500)).toBe(false);
    expect(winterPlayQualifies(play({ misses: 0, maxCombo: 500 }), requirements!, 'HD', null)).toBe(false);
  });

  it('rejects invalid conditions and conflicting mod lists', () => {
    expect(validateWinterRequirements({ minAccuracy: 101 })).toBeNull();
    expect(validateWinterRequirements({ requiredMods: ['HD'], forbiddenMods: ['HD'] })).toBeNull();
    expect(validateWinterRequirements({ challengeRequirement: 'Unknown' })).toBeNull();
    expect(compareWinterPlays(play({ score: 900_000 }), play({ score: 850_000 }), 'Best Accuracy')).toBe(0);
    expect(compareWinterPlays(play({ accuracy: 99 }), play({ accuracy: 98 }), 'Top #1 Score')).toBe(0);
    expect(validateWinterModRequirement('HDHR')).toBe('HDHR');
    expect(validateWinterModRequirement('HDT')).toBeNull();
  });
});

describe('osu!Winter Algeria schedule', () => {
  it('converts the selected Algeria local time to the correct UTC instant', () => {
    expect(winterAlgiersInstant('2027-01-10', '18:00')?.toISOString()).toBe('2027-01-10T17:00:00.000Z');
    expect(winterAlgiersInstant('2027-01-10', '25:00')).toBeNull();
    expect(winterAlgiersInstant('2027-02-31', '18:00')).toBeNull();
  });

  it('calculates the consecutive 20-day schedule dates', () => {
    expect(winterDayDate('2027-01-10', 1)).toBe('2027-01-10');
    expect(winterDayDate('2027-01-10', 20)).toBe('2027-01-29');
  });
});

