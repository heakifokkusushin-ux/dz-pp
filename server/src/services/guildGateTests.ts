import crypto from 'node:crypto';
import { pool } from '../db.js';
import { gateRanks, GuildGateRuleError, normalizeGateRequirements, validateGateScore } from '../domain/beatmapHunts/gateTests.js';
import { GUILD_RANKS } from '../domain/beatmapHunts/rules.js';
import { hasPassedGateTest, listGateTests } from '../repos/guildGateTests.js';
import { gateForRank, maybePromoteGuildPlayer } from './guildProgression.js';
import { fetchBeatmapAnyStatus, fetchScoreById } from './osu.js';

export async function getGateTestStatus(userId: number) {
  const client = await pool.connect();
  try {
    const { rows } = await client.query('SELECT * FROM user_guild_profiles WHERE user_id = $1', [userId]);
    const profile = rows[0];
    if (!profile?.onboarding_completed) throw new GuildGateRuleError('Finish Guild registration first.');
    const gates = await listGateTests(client);
    const nextRank = GUILD_RANKS[GUILD_RANKS.indexOf(profile.guild_rank) + 1] ?? null;
    const gate = gates.find((test) => test.target_rank === nextRank) ?? null;
    const progression = nextRank ? await gateForRank(userId, nextRank, client, profile.family_gate_reset_at) : { satisfied: true, reason: 'The highest rank has been reached.' };
    const passed = nextRank ? await hasPassedGateTest(userId, profile.guild_rank, nextRank, profile.rank_gate_started_at, client) : false;
    return { currentRank: profile.guild_rank, nextRank, exp: Number(profile.guild_exp), requiredExp: gate?.min_exp == null ? null : Number(gate.min_exp), progressionSatisfied: progression.satisfied, progressionReason: progression.reason, passed, inTransit: Boolean(profile.travel_destination), gates };
  } finally { client.release(); }
}

export async function configureGateTest(adminId: number, rank: string, input: Record<string, unknown>) {
  if (!gateRanks.includes(rank as (typeof gateRanks)[number])) throw new GuildGateRuleError('Choose one of the seven promotion gates.');
  const difficultyId = Number(input.difficultyId);
  if (!Number.isSafeInteger(difficultyId) || difficultyId <= 0) throw new GuildGateRuleError('Enter a positive beatmap difficulty ID.');
  const requirements = normalizeGateRequirements(input.requirements);
  const beatmap = await fetchBeatmapAnyStatus(difficultyId);
  if (beatmap.modeInt !== 0) throw new GuildGateRuleError('Gate Tests must use osu!standard beatmaps.');
  if (requirements.fullCombo && !beatmap.maxCombo) throw new GuildGateRuleError('This beatmap does not have a known maximum combo.');
  await pool.query(`UPDATE guild_gate_tests SET difficulty_id = $2, title = $3, max_combo = $4,
    requirements = $5::jsonb, enabled = $6, revision = revision + 1, updated_by = $7, updated_at = now()
    WHERE target_rank = $1`, [rank, difficultyId, `${beatmap.artist} — ${beatmap.title} [${beatmap.difficultyName}]`, beatmap.maxCombo, JSON.stringify(requirements), input.enabled === true, adminId]);
  return { ok: true };
}

export async function importGateTestScore(userId: number, rawScore: string) {
  const match = rawScore.trim().match(/^(?:https:\/\/osu\.ppy\.sh\/scores\/(?:osu\/)?)?(\d+)\/?$/);
  const scoreId = match ? Number(match[1]) : NaN;
  if (!Number.isSafeInteger(scoreId) || scoreId <= 0) throw new GuildGateRuleError('Enter a valid osu! score URL or ID.');
  const status = await getGateTestStatus(userId);
  const initialGate = status.gates.find((test) => test.target_rank === status.nextRank);
  if (!initialGate?.enabled || status.passed || status.inTransit) throw new GuildGateRuleError('No available Gate Test. Check your registration, travel and test status.');
  const score = await fetchScoreById(scoreId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT p.*, u.osu_id, u.country_code FROM user_guild_profiles p JOIN users u ON u.id = p.user_id WHERE p.user_id = $1 FOR UPDATE OF p', [userId]);
    const profile = rows[0];
    if (!profile || profile.country_code.trim().toUpperCase() !== 'DZ' || !profile.onboarding_completed || profile.registration_status !== 'ACTIVE' || profile.travel_destination || profile.guild_rank !== status.currentRank) throw new GuildGateRuleError('Your Guild eligibility or rank changed. Reload the Gate Test.');
    const result = await client.query('SELECT t.*, d.min_exp FROM guild_gate_tests t JOIN guild_rank_definitions d ON d.rank = t.target_rank WHERE t.target_rank = $1 FOR SHARE OF t', [status.nextRank]);
    const gate = result.rows[0];
    if (!gate?.enabled || gate.revision !== initialGate.revision || gate.min_exp == null || Number(profile.guild_exp) < Number(gate.min_exp)) throw new GuildGateRuleError('Meet the EXP threshold and use the current published Gate Test.');
    const progression = await gateForRank(userId, status.nextRank!, client, profile.family_gate_reset_at);
    if (!progression.satisfied) throw new GuildGateRuleError('Complete the Guild progression requirements first: ' + progression.reason);
    const since = new Date(Math.max(new Date(profile.rank_gate_started_at).getTime(), new Date(gate.updated_at).getTime()));
    validateGateScore(score, { osuId: Number(profile.osu_id), difficultyId: Number(gate.difficulty_id), requirements: gate.requirements, maxCombo: gate.max_combo, since });
    const inserted = await client.query(`INSERT INTO guild_gate_passes (id, user_id, from_rank, target_rank, gate_revision, rank_started_at, osu_score_id, score_snapshot)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) ON CONFLICT DO NOTHING RETURNING id`, [crypto.randomUUID(), userId, profile.guild_rank, status.nextRank, gate.revision, profile.rank_gate_started_at, score.osuScoreId, JSON.stringify(score)]);
    if (!inserted.rows.length) throw new GuildGateRuleError('This Gate Test was already passed.');
    const rank = await maybePromoteGuildPlayer(userId, client);
    await client.query('COMMIT');
    return { ok: true, rank, reviewPending: status.nextRank === 'ADAMANTITE' };
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}
