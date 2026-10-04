import { GUILD_RANKS, qualifyAttempt, type HuntRequirements } from './rules.js';

export class GuildGateRuleError extends Error {}
export const gateRanks = GUILD_RANKS.slice(1);
const challenges = ['minAccuracy', 'maxMisses', 'minCombo', 'minScore', 'minPp', 'fullCombo'] as const;
const mods = ['NM', 'FM', 'HD', 'HR', 'DT', 'NC', 'HT', 'EZ', 'FL', 'SD', 'PF', 'NF', 'SO'];

export function normalizeGateRequirements(input: unknown): HuntRequirements {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new GuildGateRuleError('Choose one Challenge Requirement and one Mod Requirement.');
  const raw = input as Record<string, unknown>;
  const chosen = challenges.filter((key) => raw[key] !== undefined);
  if (chosen.length !== 1) throw new GuildGateRuleError('A Gate Test must have exactly one Challenge Requirement.');
  const key = chosen[0];
  const value = raw[key];
  if (key === 'fullCombo' ? value !== true : typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (key === 'minAccuracy' && value > 100) || (['maxMisses', 'minCombo', 'minScore'].includes(key) && !Number.isInteger(value))) throw new GuildGateRuleError('Invalid Challenge Requirement value.');
  if (!Array.isArray(raw.requiredMods) || !raw.requiredMods.length || raw.requiredMods.some((mod) => typeof mod !== 'string' || !mods.includes(mod))) throw new GuildGateRuleError('Choose a valid Mod Requirement.');
  const requiredMods = [...new Set(raw.requiredMods as string[])];
  if (requiredMods.some((mod) => ['NM', 'FM'].includes(mod)) && requiredMods.length !== 1) throw new GuildGateRuleError('NM and FM cannot be combined with other mods.');
  return { [key]: value, requiredMods, exactMods: true };
}

export function validateGateScore(score: { userId: number; beatmapId: number | null; ruleset: string | null; passed: boolean; endedAt: string | null; mods: string; accuracy: number; maxCombo: number; misses: number; score: number; pp: number | null }, context: { osuId: number; difficultyId: number; requirements: HuntRequirements; maxCombo: number | null; since: string | Date }, now = Date.now()) {
  if (score.userId !== context.osuId) throw new GuildGateRuleError('This score does not belong to your osu! account.');
  if (score.beatmapId !== context.difficultyId || score.ruleset !== 'osu' || !score.passed) throw new GuildGateRuleError('Pass the configured osu!standard Gate Test beatmap.');
  const ended = score.endedAt ? new Date(score.endedAt).getTime() : NaN;
  if (!Number.isFinite(ended) || ended < new Date(context.since).getTime() || ended > now) throw new GuildGateRuleError('Play this test after entering your current rank and after the test was configured.');
  const normalize = (value: string) => value.toUpperCase().replace(/[\s/+]/g, '').match(/.{1,2}/g)?.filter((mod) => mod !== 'NM').sort().join('') ?? '';
  const required = context.requirements.requiredMods ?? ['NM'];
  if (!required.includes('FM') && normalize(score.mods) !== normalize(required.join(''))) throw new GuildGateRuleError('Use the exact test mods. NM means No Mods.');
  const qualification = qualifyAttempt({ ...context.requirements, requiredMods: ['FM'], exactMods: false }, score);
  if (!qualification.qualifies) throw new GuildGateRuleError(qualification.failureReason ?? 'Gate Test requirement not met.');
  if (context.requirements.fullCombo && context.maxCombo != null && score.maxCombo < context.maxCombo) throw new GuildGateRuleError('A full combo of the configured beatmap is required.');
}
