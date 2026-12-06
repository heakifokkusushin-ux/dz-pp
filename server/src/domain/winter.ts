export const WINTER_DAYS = 20;

export const WINTER_ORDERINGS = [
  'Top #1 Score',
  'Best Accuracy',
  'Lowest Miss Count',
] as const;

export interface WinterRequirements {
  challengeRequirement?: 'Full Combo' | 'Best Accuracy' | 'Lowest Miss Count' | 'Top #1 Score';
  minAccuracy?: number | null;
  maxMisses?: number | null;
  minCombo?: number | null;
  fullCombo?: boolean;
  requiredMods?: string[];
  forbiddenMods?: string[];
}

export interface WinterPlay {
  score: number;
  accuracy: number;
  misses: number;
  maxCombo: number;
  mods: string;
}

export function splitWinterMods(value: string | string[]): string[] {
  if (Array.isArray(value)) return value.map((mod) => mod.trim().toUpperCase());
  const normalized = value.trim().toUpperCase().replace(/\s+/g, '');
  if (normalized === 'NM' || normalized === 'FM' || normalized === '') return [];
  if (!/^(?:[A-Z0-9]{2})+$/.test(normalized)) return [];
  return normalized.match(/[A-Z0-9]{2}/g) ?? [];
}

export function validateWinterModRequirement(value: string): string | null {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, '');
  if (normalized.length > 16) return null;
  if (normalized === 'NM' || normalized === 'FM') return normalized;
  if (!/^(?:[A-Z0-9]{2})+$/.test(normalized)) return null;
  const mods = splitWinterMods(normalized);
  return mods.length > 0 && new Set(mods).size === mods.length ? normalized : null;
}

export function validateWinterRequirements(value: unknown): WinterRequirements | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const ordering = input.challengeRequirement ?? 'Top #1 Score';
  if (!['Full Combo', ...WINTER_ORDERINGS].includes(ordering as never)) return null;
  const numberOrNull = (key: string, min: number, max: number): number | null | undefined => {
    const raw = input[key];
    if (raw === undefined || raw === null || raw === '') return undefined;
    const number = Number(raw);
    return Number.isFinite(number) && number >= min && number <= max ? number : null;
  };
  const minAccuracy = numberOrNull('minAccuracy', 0, 100);
  const maxMisses = numberOrNull('maxMisses', 0, 1_000_000);
  const minCombo = numberOrNull('minCombo', 0, 1_000_000);
  if (minAccuracy === null || maxMisses === null || minCombo === null) return null;
  const mods = (key: string): string[] | null => {
    const raw = input[key];
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'string')) return null;
    const parsed = splitWinterMods(raw as string[]);
    if (parsed.length !== raw.length || parsed.some((mod) => !/^[A-Z0-9]{2}$/.test(mod)) || new Set(parsed).size !== parsed.length) return null;
    return parsed;
  };
  const requiredMods = mods('requiredMods');
  const forbiddenMods = mods('forbiddenMods');
  if (!requiredMods || !forbiddenMods || requiredMods.some((mod) => forbiddenMods.includes(mod))) return null;
  if (input.fullCombo !== undefined && typeof input.fullCombo !== 'boolean') return null;
  return {
    challengeRequirement: ordering as WinterRequirements['challengeRequirement'],
    ...(minAccuracy === undefined ? {} : { minAccuracy }),
    ...(maxMisses === undefined ? {} : { maxMisses }),
    ...(minCombo === undefined ? {} : { minCombo }),
    fullCombo: input.fullCombo === true || ordering === 'Full Combo',
    requiredMods,
    forbiddenMods,
  };
}

export function winterPlayQualifies(
  play: WinterPlay,
  requirements: WinterRequirements,
  modRequirement: string,
  beatmapMaxCombo: number | null,
): boolean {
  const played = new Set(splitWinterMods(play.mods));
  const exact = splitWinterMods(modRequirement);
  const additionalRequired = requirements.requiredMods ?? [];
  if (modRequirement.trim().toUpperCase() !== 'FM') {
    if (exact.length === 0) {
      if (played.size !== 0 || additionalRequired.length > 0) return false;
    } else if (additionalRequired.length === 0) {
      if (played.size !== exact.length || exact.some((mod) => !played.has(mod))) return false;
    } else if ([...exact, ...additionalRequired].some((mod) => !played.has(mod))) {
      return false;
    }
  }
  if (additionalRequired.some((mod) => !played.has(mod))) return false;
  if ((requirements.forbiddenMods ?? []).some((mod) => played.has(mod))) return false;
  if (requirements.minAccuracy != null && play.accuracy < requirements.minAccuracy) return false;
  if (requirements.maxMisses != null && play.misses > requirements.maxMisses) return false;
  if (requirements.minCombo != null && play.maxCombo < requirements.minCombo) return false;
  if (requirements.fullCombo || requirements.challengeRequirement === 'Full Combo') {
    if (play.misses !== 0 || !beatmapMaxCombo || play.maxCombo !== beatmapMaxCombo) return false;
  }
  return true;
}

export function compareWinterPlays(
  a: WinterPlay,
  b: WinterPlay,
  ordering: WinterRequirements['challengeRequirement'] = 'Top #1 Score',
): number {
  if (ordering === 'Best Accuracy') return b.accuracy - a.accuracy;
  if (ordering === 'Lowest Miss Count') return a.misses - b.misses;
  return b.score - a.score;
}

/** Algeria uses UTC+01:00 year-round. Store schedule instants as timestamptz. */
export function winterAlgiersInstant(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const calendarDate = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) return null;
  const instant = new Date(`${date}T${time}:00+01:00`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

export function winterDayDate(startDate: string, dayNumber: number): string {
  const date = new Date(`${startDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dayNumber - 1);
  return date.toISOString().slice(0, 10);
}
