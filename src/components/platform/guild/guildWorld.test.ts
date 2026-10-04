import { describe, expect, it } from 'vitest';
import { kingdomThreat, worldRegions } from './guildWorld';

describe('kingdom expedition intel', () => {
  it('classifies star boundaries without changing official hunt tiers', () => {
    expect([3.99, 4, 4.99, 5, 5.99, 6, 6.99, 7].map(stars => kingdomThreat('SORCERER_KINGDOM', stars))).toEqual(['Skeleton', 'Skeleton Warrior', 'Skeleton Warrior', 'Death Knight', 'Death Knight', 'Elder Lich', 'Elder Lich', 'Dragon Lord']);
  });
  it('gives each kingdom distinct regional intelligence', () => {
    expect(Object.keys(worldRegions)).toHaveLength(4);
    expect(new Set(Object.values(worldRegions).map(region => region.culture)).size).toBe(4);
    expect(worldRegions.ROBLE_HOLY_KINGDOM.capital).toBe('Hoburns');
    expect(worldRegions.SORCERER_KINGDOM.capital).toBe('E-Rantel');
    for (const region of Object.values(worldRegions)) expect(region.threats).toHaveLength(5);
  });
  it('uses safe generic classifications for an unknown kingdom', () => {
    expect(kingdomThreat(null, 5)).toBe('Elite');
  });
});
