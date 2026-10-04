import { describe, expect, it } from 'vitest';
import { kingdomLoreChapters } from './guildLore';

describe('adventurer kingdom chronicles', () => {
  it('gives each kingdom its own authored chapters instead of the reference document', () => {
    for (const kingdom of ['RE_ESTIZE', 'BAHARUTH', 'SORCERER_KINGDOM', 'ROBLE_HOLY_KINGDOM']) {
      const chapters = kingdomLoreChapters(kingdom);
      expect(chapters.length).toBeGreaterThanOrEqual(8);
      expect(chapters.every(chapter => chapter.content.length > 350)).toBe(true);
      const text = chapters.map(chapter => chapter.title + '\n' + chapter.content).join('\n');
      expect(text).not.toMatch(/project|platform|client|website|osu!|DZP|```|^# /im);
    }
    expect(kingdomLoreChapters('unknown')).toEqual([]);
  });
  it('keeps Roble focused on its cities, people, frontier and recovery', () => {
    const chapters = kingdomLoreChapters('ROBLE_HOLY_KINGDOM');
    const text = chapters.map(chapter => chapter.content).join('\n');
    for (const name of ['Hoburns', 'Kalinsha', 'Prart', 'Rimun', 'Debone', 'Calca', 'Kelart', 'Remedios', 'Neia', 'Bafolk', 'Zern']) expect(text).toContain(name);
    expect(text).not.toMatch(/Arwintar|Fluder|Blue Roses|Lakyus|runecraft/i);
    expect(chapters.some(chapter => /recovery/i.test(chapter.title))).toBe(true);
  });
  it('retains important kingdom-specific names and distinguishes related political history', () => {
    expect(kingdomLoreChapters('RE_ESTIZE').map(chapter => chapter.content).join('\n')).toContain('Lakyus');
    expect(kingdomLoreChapters('BAHARUTH').map(chapter => chapter.content).join('\n')).toContain('Jircniv');
    const sorcerer = kingdomLoreChapters('SORCERER_KINGDOM').map(chapter => chapter.content).join('\n');
    expect(sorcerer).toContain('Pluton Ainzach');
    expect(sorcerer).toContain('Albedo');
    expect(sorcerer).toContain('exploration of the unknown');
  });
});
