import { pool } from '../db.js';
import { fetchScoreById, fetchUserRecentScoresForDifficulty } from './osu.js';
import type { PoolClient } from 'pg';
import { notify } from './guildNotifications.js';

export class GuildWarRuleError extends Error {}

export function parseWarScoreId(input: string): number | null {
  const value = input.trim();
  const match = value.match(/^(?:https:\/\/osu\.ppy\.sh\/scores\/(?:osu\/)?)?(\d+)\/?$/);
  const scoreId = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(scoreId) && scoreId > 0 ? scoreId : null;
}

export function warModsMatch(actual: string, required: string) {
  const normalized = (value: string) => value.toUpperCase().replace(/[\s/+]/g, '').match(/.{1,2}/g)?.sort().join('') ?? '';
  const requirement = required.toUpperCase().replace(/[\s_]/g, '');
  if (requirement === 'FM' || requirement === '') return true;
  if (['NM', 'NOMOD', 'NOMODS'].includes(requirement)) return actual === '' || actual.toUpperCase() === 'NM';
  return normalized(actual) === normalized(required);
}

export function normalizeWarChallengeRequirements(input: unknown): Record<string, unknown> {
  if (input == null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) throw new GuildWarRuleError('VIP score requirements must be an object.');
  const source = input as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  const numeric: Array<[string, number, number, boolean]> = [
    ['minAccuracy', 0, 100, false],
    ['minCombo', 0, Number.MAX_SAFE_INTEGER, true],
    ['maxMisses', 0, Number.MAX_SAFE_INTEGER, true],
    ['minScore', 0, Number.MAX_SAFE_INTEGER, true],
    ['minPp', 0, Number.MAX_SAFE_INTEGER, false],
  ];
  for (const [key, min, max, integerOnly] of numeric) {
    if (source[key] == null) continue;
    const value = Number(source[key]);
    if (!Number.isFinite(value) || value < min || value > max || (integerOnly && !Number.isInteger(value))) {
      throw new GuildWarRuleError(`Invalid VIP ${key} requirement.`);
    }
    result[key] = value;
  }
  if (source.fullCombo != null) {
    if (typeof source.fullCombo !== 'boolean') throw new GuildWarRuleError('VIP fullCombo requirement must be a boolean.');
    result.fullCombo = source.fullCombo;
  }
  return result;
}

type WarScoreDetail = Awaited<ReturnType<typeof fetchScoreById>>;
export function validateWarScore(score: WarScoreDetail, context: { osuId: number; beatmapId: number; modRequirement: string; startsAt: string; endsAt: string }, now = Date.now()) {
  if (score.userId !== context.osuId) throw new GuildWarRuleError('This score does not belong to your osu! account.');
  if (score.beatmapId !== context.beatmapId || score.ruleset !== 'osu') throw new GuildWarRuleError('This score is not for the assigned osu!standard Throne Quest.');
  if (!score.passed || !warModsMatch(score.mods, context.modRequirement)) throw new GuildWarRuleError('Pass the map using the exact contract mods. NM means No Mods.');
  const endedAt = score.endedAt ? new Date(score.endedAt).getTime() : NaN;
  if (!Number.isFinite(endedAt) || endedAt < new Date(context.startsAt).getTime() || endedAt > Math.min(new Date(context.endsAt).getTime(), now)) throw new GuildWarRuleError('The score must have been played during this war cycle.');
}

async function warQuestAccess(cycleId: string, questId: string, userId: number, db: PoolClient | typeof pool = pool, requirePresence = true) {
  const { rows: cycles } = await db.query('SELECT id, starts_at, ends_at, status FROM guild_war_cycles WHERE id=$1', [cycleId]);
  const cycle = cycles[0];
  if (!cycle || ['COMPLETED', 'POSTPONED'].includes(cycle.status) || phaseFor(new Date(cycle.starts_at)) !== 'MASCARA') throw new GuildWarRuleError('Throne scores can only be imported during the active Mascara Phase.');
  const { rows: members } = await db.query('SELECT u.osu_id,u.country_code,g.kingdom,g.travel_destination,p.summoned_at,p.summons_expires_at FROM guild_war_participants p JOIN users u ON u.id=p.user_id JOIN user_guild_profiles g ON g.user_id=p.user_id WHERE p.cycle_id=$1 AND p.user_id=$2 AND p.active=true', [cycleId, userId]);
  const member = members[0];
  if (!member || String(member.country_code).trim().toUpperCase() !== 'DZ') throw new GuildWarRuleError('Only registered Algerian war participants can submit scores.');
  const summoned = member.summoned_at && member.summons_expires_at && new Date(member.summons_expires_at).getTime() > Date.now();
  if (requirePresence && !summoned && (member.kingdom !== 'SORCERER_KINGDOM' || member.travel_destination)) throw new GuildWarRuleError('Use your War Summons or arrive at E-Rantel before importing scores.');
  const { rows: quests } = await db.query('SELECT q.id,m.difficulty_id,m.beatmap_id,m.mod_requirement,m.challenge_requirement FROM guild_war_quests q JOIN guild_war_maps m ON m.id=q.map_id WHERE q.id=$1 AND q.cycle_id=$2', [questId, cycleId]);
  if (!quests[0]) throw new GuildWarRuleError('This Throne Quest does not belong to the selected war.');
  return { cycle, member, quest: quests[0] };
}

async function saveWarScore(cycleId: string, questId: string, userId: number, score: WarScoreDetail, requirePresence = true) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
    const access = await warQuestAccess(cycleId, questId, userId, client, requirePresence);
    validateWarScore(score, { osuId: Number(access.member.osu_id), beatmapId: Number(access.quest.beatmap_id), modRequirement: access.quest.mod_requirement, startsAt: access.cycle.starts_at, endsAt: access.cycle.ends_at });
    const category = qualifiesWar(score, access.quest.challenge_requirement) ? 'QUALIFIED' : 'ATTEMPT';
    await client.query(
      `INSERT INTO guild_war_attempts (id,cycle_id,quest_id,user_id,osu_score_id,score,accuracy,max_combo,misses,mods,pp,passed,category,ended_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (quest_id,user_id) DO UPDATE SET osu_score_id=EXCLUDED.osu_score_id,score=EXCLUDED.score,accuracy=EXCLUDED.accuracy,max_combo=EXCLUDED.max_combo,misses=EXCLUDED.misses,mods=EXCLUDED.mods,pp=EXCLUDED.pp,passed=EXCLUDED.passed,category=EXCLUDED.category,ended_at=EXCLUDED.ended_at,imported_at=now()
       WHERE (guild_war_attempts.category='ATTEMPT' AND EXCLUDED.category='QUALIFIED') OR (guild_war_attempts.category=EXCLUDED.category AND (EXCLUDED.score,EXCLUDED.accuracy,EXCLUDED.max_combo) > (guild_war_attempts.score,guild_war_attempts.accuracy,guild_war_attempts.max_combo))`,
      [crypto.randomUUID(),cycleId,questId,userId,score.osuScoreId,score.score,score.accuracy,score.maxCombo,score.misses,score.mods,score.pp,score.passed,category,score.endedAt],
    );
    await recalculateWarScore(cycleId, client);
    await client.query('COMMIT');
    return { ok: true, category, message: 'Verified score processed. Your best qualifying record is retained.' };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function importWarQuestScore(cycleId: string, questId: string, userId: number, input: string) {
  const scoreId = parseWarScoreId(input);
  if (!scoreId) throw new GuildWarRuleError('Enter a valid osu! score URL or score ID.');
  await warQuestAccess(cycleId, questId, userId);
  return saveWarScore(cycleId, questId, userId, await fetchScoreById(scoreId));
}

export async function loadWarQuestScore(cycleId: string, questId: string, userId: number) {
  const access = await warQuestAccess(cycleId, questId, userId);
  const scores = await fetchUserRecentScoresForDifficulty(Number(access.quest.difficulty_id), Number(access.member.osu_id));
  const candidates = scores.filter((score) => score.passed && score.beatmapId === Number(access.quest.beatmap_id) && warModsMatch(score.mods, access.quest.mod_requirement))
    .sort((first, second) => Number(qualifiesWar(second, access.quest.challenge_requirement)) - Number(qualifiesWar(first, access.quest.challenge_requirement)) || second.score - first.score || second.accuracy - first.accuracy);
  for (const candidate of candidates) {
    const score = await fetchScoreById(candidate.osuScoreId);
    try { validateWarScore(score, { osuId: Number(access.member.osu_id), beatmapId: Number(access.quest.beatmap_id), modRequirement: access.quest.mod_requirement, startsAt: access.cycle.starts_at, endsAt: access.cycle.ends_at }); }
    catch (error) { if (error instanceof GuildWarRuleError) continue; throw error; }
    return saveWarScore(cycleId, questId, userId, score);
  }
  throw new GuildWarRuleError('No matching recent score was found. You can import a score URL instead.');
}

const WAR_SYNC_YIELD_MS = 50;

export const KINGDOMS = ['RE_ESTIZE', 'BAHARUTH', 'SORCERER_KINGDOM', 'ROBLE_HOLY_KINGDOM'] as const;
export type Kingdom = typeof KINGDOMS[number];
export type WarPhase = 'REGISTRATION' | 'TRUMP' | 'REVIEW' | 'REVEAL' | 'MASCARA' | 'POSTPONED' | 'COMPLETED';

export const WAR_EVENT_DAYS = 20;
export const WAR_GAP_DAYS = 60;
const MS_PER_DAY = 86_400_000;
export const WAR_PRIMARY_VIP_SUPPLIER_OSU_ID = 18844163;

const isKingdom = (value: unknown): value is Kingdom => typeof value === 'string' && KINGDOMS.includes(value as Kingdom);

export function phaseFor(start: Date, now = new Date()): WarPhase {
  const days = (now.getTime() - start.getTime()) / MS_PER_DAY;
  if (days < 6) return 'REGISTRATION';
  if (days < 8) return 'TRUMP';
  if (days < 10) return 'REVIEW';
  if (days < 11) return 'REVEAL';
  if (days < 20) return 'MASCARA';
  return 'COMPLETED';
}

export function warScore(baseExp: 500 | 0, placement: number | null, category: 'QUALIFIED' | 'ATTEMPT', bonuses: Map<number, number>): number {
  if (placement === null) return baseExp;
  const bonus = bonuses.get(placement) ?? 0;
  return baseExp + (category === 'ATTEMPT' ? Math.floor(bonus * 0.7) : bonus);
}

export function warSummonsOpen(start: Date, ends: Date, now = new Date()) {
  const phase = phaseFor(start, now);
  return phase === 'MASCARA' || (phase === 'COMPLETED' && now.getTime() < ends.getTime() + 2 * 86_400_000);
}

export async function getActiveWar(now = new Date()) {
  const { rows } = await pool.query("SELECT * FROM guild_war_cycles WHERE status <> 'POSTPONED' AND starts_at <= $1 ORDER BY starts_at DESC LIMIT 1", [now]);
  const cycle = rows[0];
  if (!cycle) return null;
  const phase = phaseFor(new Date(cycle.starts_at), now) as WarPhase;
  if (phase === 'COMPLETED' && cycle.status !== 'COMPLETED') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycle.id]);
      const { rows: updated } = await client.query(
        "UPDATE guild_war_cycles SET status='COMPLETED', completed_at=COALESCE(completed_at, now()) WHERE id=$1 AND status NOT IN ('COMPLETED','POSTPONED') RETURNING *",
        [cycle.id],
      );
      if (updated[0]) {
        const { rows: champion } = await client.query(
          `SELECT p.user_id, COALESCE(SUM(a.war_score),0)::int AS total_war_score
             FROM guild_war_participants p
             LEFT JOIN guild_war_attempts a ON a.cycle_id=p.cycle_id AND a.user_id=p.user_id
            WHERE p.cycle_id=$1 AND p.active=true
            GROUP BY p.user_id
            ORDER BY total_war_score DESC, p.user_id ASC
            LIMIT 1`,
          [cycle.id],
        );
        if (champion[0]) {
          const reward = await client.query(
            `INSERT INTO guild_war_champion_rewards (id,cycle_id,user_id,supporter_months)
             VALUES ($1,$2,$3,1)
             ON CONFLICT (cycle_id) DO NOTHING
             RETURNING *`,
            [crypto.randomUUID(), cycle.id, Number(champion[0].user_id)],
          );
          if (reward.rows[0]) {
            await notify(
              client,
              Number(champion[0].user_id),
              'WAR_CHAMPION_REWARD',
              'You are the Kingdoms War champion. Your one-month osu!supporter reward is pending Guild fulfillment.',
              { cycleId: cycle.id, rewardId: reward.rows[0].id, supporterMonths: 1, status: 'PENDING' },
            );
          }
        }
      }
      await client.query('COMMIT');
      return updated[0] ? { ...updated[0], phase: 'COMPLETED' as const } : null;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  if (phase === 'COMPLETED') return null;
  return { ...cycle, phase };
}

export async function listWarChampionRewards() {
  const { rows } = await pool.query(
    `SELECT r.*, COALESCE(g.adventurer_name,u.username) AS username, u.osu_id
       FROM guild_war_champion_rewards r
       JOIN users u ON u.id=r.user_id
       LEFT JOIN user_guild_profiles g ON g.user_id=r.user_id
      ORDER BY r.created_at DESC`,
  );
  return rows;
}

export async function markWarChampionRewardAwarded(rewardId: string, adminUserId: number, fulfillmentReference: string) {
  const reference = fulfillmentReference.trim().slice(0, 500);
  if (!reference) throw new Error('A fulfillment reference is required.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE guild_war_champion_rewards
          SET status='AWARDED', awarded_at=COALESCE(awarded_at, now()), awarded_by=$2, fulfillment_reference=$3
        WHERE id=$1 AND status='PENDING'
        RETURNING *`,
      [rewardId, adminUserId, reference],
    );
    if (!rows[0]) throw new Error('Champion reward is unavailable or has already been fulfilled.');
    await notify(
      client,
      Number(rows[0].user_id),
      'WAR_CHAMPION_REWARD',
      'Your one-month osu!supporter champion reward has been fulfilled by the Guild.',
      { cycleId: rows[0].cycle_id, rewardId: rows[0].id, supporterMonths: rows[0].supporter_months, status: 'AWARDED' },
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function useWarSummons(cycleId: string, userId: number) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: cycles } = await client.query('SELECT * FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
    const active = cycles[0];
    if (!active || ['COMPLETED', 'POSTPONED'].includes(active.status) || phaseFor(new Date(active.starts_at)) !== 'MASCARA')
      throw new Error('War Summons is only available during the Mascara Phase.');
    const { rows } = await client.query(
      `UPDATE guild_war_participants
          SET summoned_at = COALESCE(summoned_at, now()),
              summons_expires_at = $3
        WHERE cycle_id = $1 AND user_id = $2 AND active = true
        RETURNING cycle_id, user_id, kingdom, summoned_at, summons_expires_at`,
      [cycleId, userId, new Date(new Date(active.ends_at).getTime() + 2 * 86_400_000)],
    );
    if (!rows[0]) throw new Error('You are not a participant in this war.');
    await client.query('COMMIT');
    return { ...rows[0], costDzp: 0, durationHours: 0 };
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

export async function hasWarSummons(cycleId: string, userId: number) {
  const { rows } = await pool.query(
    `SELECT cycle_id, user_id, kingdom, summoned_at, summons_expires_at
       FROM guild_war_participants
      WHERE cycle_id = $1 AND user_id = $2 AND active = true
        AND summoned_at IS NOT NULL AND summons_expires_at > now()`,
    [cycleId, userId],
  );
  return rows[0] ?? null;
}

export async function createWarCycle(startsAt: Date) {
  if (!Number.isFinite(startsAt.getTime())) throw new Error('Invalid war start time.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize the gap check with another War-cycle creation. Without a
    // transaction-scoped advisory lock, two simultaneous admin requests can
    // both observe the same previous cycle and insert overlapping cycles.
    await client.query('SELECT pg_advisory_xact_lock(1002)');
    const { rows: previous } = await client.query('SELECT ends_at FROM guild_war_cycles WHERE status <> \'POSTPONED\' ORDER BY starts_at DESC LIMIT 1');
    if (previous[0]) {
      const earliest = new Date(new Date(previous[0].ends_at).getTime() + WAR_GAP_DAYS * MS_PER_DAY);
      if (startsAt.getTime() < earliest.getTime()) throw new Error('The next Kingdoms War cannot start until 60 days after the previous 20-day event ends.');
    }
    const id = crypto.randomUUID();
    const endsAt = new Date(startsAt.getTime() + WAR_EVENT_DAYS * MS_PER_DAY);
    const result = await client.query(
      "INSERT INTO guild_war_cycles (id, starts_at, ends_at) VALUES ($1,$2,$3) RETURNING *",
      [id, startsAt, endsAt],
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function selectTopRoster(cycleId: string): Promise<{ postponed: boolean; counts: Record<Kingdom, number> }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: cycleRows } = await client.query(
      'SELECT starts_at, status FROM guild_war_cycles WHERE id=$1 FOR UPDATE',
      [cycleId],
    );
    if (!cycleRows[0]) throw new Error('War cycle not found.');
    if (['COMPLETED', 'POSTPONED'].includes(cycleRows[0].status) || phaseFor(new Date(cycleRows[0].starts_at)) !== 'REGISTRATION')
      throw new Error('The War roster can only be selected during the Registration Phase.');
    const counts = {} as Record<Kingdom, number>;
    for (const kingdom of KINGDOMS) {
      const { rows } = await client.query(
        `SELECT p.user_id, p.kingdom, p.guild_rank, p.guild_exp,
                row_number() OVER (ORDER BY r.rank_order DESC, p.guild_exp DESC, p.user_id ASC) AS roster_rank
           FROM user_guild_profiles p
           JOIN guild_rank_definitions r ON r.rank = p.guild_rank
          WHERE p.registration_status = 'ACTIVE' AND p.kingdom = $1
          ORDER BY r.rank_order DESC, p.guild_exp DESC, p.user_id ASC
          LIMIT 3`, [kingdom],
      );
      counts[kingdom] = rows.length;
      for (const row of rows) {
        await client.query(
          `INSERT INTO guild_war_participants (cycle_id,user_id,kingdom,roster_rank,guild_rank,guild_exp)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (cycle_id,user_id) DO UPDATE SET kingdom=EXCLUDED.kingdom,roster_rank=EXCLUDED.roster_rank,guild_rank=EXCLUDED.guild_rank,guild_exp=EXCLUDED.guild_exp,active=true`,
          [cycleId, row.user_id, kingdom, Number(row.roster_rank), row.guild_rank, Number(row.guild_exp)],
        );
      }
    }
    const postponed = KINGDOMS.some((kingdom) => counts[kingdom] < 2);
    await client.query("UPDATE guild_war_cycles SET status = $2, postponed_reason = $3 WHERE id = $1", [cycleId, postponed ? 'POSTPONED' : 'REGISTRATION', postponed ? 'Every kingdom must have at least 2 eligible top adventurers.' : null]);
    await client.query('COMMIT');
    return { postponed, counts };
  } catch (error) {
    await client.query('ROLLBACK'); throw error;
  } finally { client.release(); }
}

export async function getWarBoard(cycleId: string, viewerUserId?: number) {
  const { rows: cycleRows } = await pool.query("SELECT * FROM guild_war_cycles WHERE id = $1", [cycleId]);
  if (!cycleRows[0]) return null;
  const { rows: participants } = await pool.query(
    `SELECT p.*, COALESCE(g.adventurer_name,u.username) AS username, u.id AS user_id FROM guild_war_participants p JOIN users u ON u.id=p.user_id LEFT JOIN user_guild_profiles g ON g.user_id=u.id WHERE p.cycle_id=$1 AND p.active=true ORDER BY p.kingdom,p.roster_rank`, [cycleId],
  );
  const { rows: quests } = await pool.query(
    `SELECT q.id,q.quest_number,m.difficulty_id,m.beatmap_id,m.beatmapset_id,m.mod_requirement,m.challenge_requirement,m.source,m.kingdom
       FROM guild_war_quests q JOIN guild_war_maps m ON m.id=q.map_id WHERE q.cycle_id=$1 ORDER BY q.quest_number`, [cycleId],
  );
  const { rows: attempts } = await pool.query(
    `SELECT a.*, COALESCE(g.adventurer_name,u.username) AS username, p.kingdom FROM guild_war_attempts a JOIN users u ON u.id=a.user_id LEFT JOIN user_guild_profiles g ON g.user_id=u.id JOIN guild_war_participants p ON p.cycle_id=a.cycle_id AND p.user_id=a.user_id WHERE a.cycle_id=$1 ORDER BY a.quest_id,a.category DESC,a.score DESC`, [cycleId],
  );
  const { rows: leaderboard } = await pool.query(
    `SELECT p.kingdom,p.roster_rank,p.user_id,COALESCE(g.adventurer_name,u.username) AS username,p.guild_rank,
            COUNT(a.id)::int AS quests_played,
            COUNT(a.id) FILTER (WHERE a.category='QUALIFIED')::int AS quests_qualified,
            COUNT(a.id) FILTER (WHERE a.category='ATTEMPT')::int AS quests_attempted,
            COALESCE(SUM(a.war_score),0)::int AS total_war_score
       FROM guild_war_participants p
       JOIN users u ON u.id=p.user_id
       LEFT JOIN user_guild_profiles g ON g.user_id=u.id
       LEFT JOIN guild_war_attempts a ON a.cycle_id=p.cycle_id AND a.user_id=p.user_id
      WHERE p.cycle_id=$1 AND p.active=true
      GROUP BY p.kingdom,p.roster_rank,p.user_id,u.username,g.adventurer_name,p.guild_rank
      ORDER BY total_war_score DESC,quests_qualified DESC,quests_played DESC,p.user_id ASC`, [cycleId],
  );
  const phase = phaseFor(new Date(cycleRows[0].starts_at));
  const viewer = viewerUserId == null ? null : participants.find((p) => Number(p.user_id) === viewerUserId);
  return {
    cycle: {
      ...cycleRows[0],
      phase,
      summonsOpen: warSummonsOpen(new Date(cycleRows[0].starts_at), new Date(cycleRows[0].ends_at)),
    },
    participants,
    quests,
    attempts,
    leaderboard,
    viewerIsParticipant: viewer != null,
    viewerSummonsActive: viewer?.summoned_at != null && viewer.summons_expires_at != null && new Date(viewer.summons_expires_at).getTime() > Date.now(),
  };
}

export async function submitTrumpCard(cycleId: string, userId: number, input: { beatmapId: number; beatmapsetId?: number | null; difficultyId: number; modRequirement?: string; notes?: string }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: cycleRows } = await client.query('SELECT starts_at,status FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
    if (!cycleRows[0]) throw new Error('War cycle not found.');
    if (['COMPLETED', 'POSTPONED'].includes(cycleRows[0].status) || phaseFor(new Date(cycleRows[0].starts_at)) !== 'TRUMP')
      throw new Error('Trump Cards can only be submitted during the Trump Card Phase.');
    const { rows: participant } = await client.query("SELECT kingdom FROM guild_war_participants WHERE cycle_id=$1 AND user_id=$2 AND active=true", [cycleId, userId]);
    if (!participant[0]) throw new Error('You are not a participant in this war.');
    const { rows } = await client.query(
    `INSERT INTO guild_war_trump_cards (id,cycle_id,user_id,kingdom,beatmap_id,beatmapset_id,difficulty_id,mod_requirement,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (cycle_id,user_id) DO UPDATE SET beatmap_id=EXCLUDED.beatmap_id,beatmapset_id=EXCLUDED.beatmapset_id,difficulty_id=EXCLUDED.difficulty_id,mod_requirement=EXCLUDED.mod_requirement,notes=EXCLUDED.notes,status='SUBMITTED',submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,review_note=NULL
     RETURNING *`, [crypto.randomUUID(),cycleId,userId,participant[0].kingdom,input.beatmapId,input.beatmapsetId ?? null,input.difficultyId,input.modRequirement ?? 'FM',input.notes ?? '']);
    await client.query('COMMIT');
    return rows[0];
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

export async function submitVipWarMap(
  cycleId: string,
  supplierUserId: number,
  input: { difficultyId: number; beatmapId: number; beatmapsetId?: number | null; modRequirement?: string; challengeRequirement?: Record<string, unknown> },
) {
  if (!Number.isInteger(input.difficultyId) || input.difficultyId <= 0 || !Number.isInteger(input.beatmapId) || input.beatmapId <= 0) throw new Error('A valid beatmap difficulty and beatmap ID are required.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: cycle } = await client.query('SELECT starts_at,status FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
    if (!cycle[0]) throw new Error('War cycle not found.');
    const phase = phaseFor(new Date(cycle[0].starts_at));
    if (cycle[0].status === 'COMPLETED' || cycle[0].status === 'POSTPONED' || phase === 'REVEAL' || phase === 'MASCARA') throw new Error('VIP maps can no longer be submitted for this war.');
    const { rows } = await client.query(
    `INSERT INTO guild_war_vip_map_submissions
      (id,cycle_id,supplier_user_id,difficulty_id,beatmap_id,beatmapset_id,mod_requirement,challenge_requirement)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [crypto.randomUUID(), cycleId, supplierUserId, input.difficultyId, input.beatmapId, input.beatmapsetId ?? null, input.modRequirement ?? 'FM', JSON.stringify(normalizeWarChallengeRequirements(input.challengeRequirement))],
  );
    await client.query('COMMIT');
    return rows[0];
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

export async function listVipWarMapSubmissions(cycleId?: string) {
  const values: unknown[] = [];
  const where = cycleId ? 'WHERE s.cycle_id=$1' : '';
  if (cycleId) values.push(cycleId);
  const { rows } = await pool.query(
    `SELECT s.*, u.username AS supplier_username, u.osu_id AS supplier_osu_id,
            r.username AS reviewer_username
       FROM guild_war_vip_map_submissions s
       JOIN users u ON u.id=s.supplier_user_id
       LEFT JOIN users r ON r.id=s.reviewed_by
      ${where}
      ORDER BY s.submitted_at DESC`,
    values,
  );
  return rows;
}

export async function reviewVipWarMap(cycleId: string, submissionId: string, reviewerUserId: number, approved: boolean, note: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: cycle } = await client.query('SELECT starts_at,status FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
    if (!cycle[0]) throw new Error('War cycle not found.');
    if (['COMPLETED', 'POSTPONED'].includes(cycle[0].status) || phaseFor(new Date(cycle[0].starts_at)) !== 'REVIEW')
      throw new Error('VIP maps can only be reviewed during the Review Phase.');
    const { rows } = await client.query(
      `UPDATE guild_war_vip_map_submissions
          SET status=$3, reviewed_by=$4, reviewed_at=now(), review_note=$5
        WHERE id=$1 AND cycle_id=$2 AND status='SUBMITTED'
        RETURNING *`,
      [submissionId, cycleId, approved ? 'APPROVED' : 'REJECTED', reviewerUserId, note.trim().slice(0, 1000)],
    );
    if (!rows[0]) throw new Error('VIP map submission is unavailable for review.');
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function syncWarScoresForUser(cycleId: string, userId: number) {
  const active = await getActiveWar();
  if (!active || active.id !== cycleId || active.phase !== 'MASCARA') return 0;
  const { rows: participant } = await pool.query("SELECT 1 FROM guild_war_participants WHERE cycle_id=$1 AND user_id=$2 AND active=true", [cycleId,userId]);
  if (!participant[0]) return 0;
  const { rows: users } = await pool.query('SELECT osu_id FROM users WHERE id=$1', [userId]);
  const osuId = Number(users[0]?.osu_id);
  if (!Number.isFinite(osuId)) return 0;
  const { rows: quests } = await pool.query(`SELECT q.id,q.quest_number,m.difficulty_id,m.beatmap_id,m.mod_requirement,m.challenge_requirement FROM guild_war_quests q JOIN guild_war_maps m ON m.id=q.map_id WHERE q.cycle_id=$1`, [cycleId]);
  let imported = 0;
  for (const quest of quests) {
    const scores = await fetchUserRecentScoresForDifficulty(Number(quest.difficulty_id), osuId);
    const candidate = scores
      .filter((score) => score.beatmapId === Number(quest.beatmap_id) && score.passed && modsMatch(score.mods, String(quest.mod_requirement)))
      .sort((a, b) => Number(qualifiesWar(b, quest.challenge_requirement)) - Number(qualifiesWar(a, quest.challenge_requirement)) || b.score - a.score || b.accuracy - a.accuracy || b.maxCombo - a.maxCombo)[0];
    if (!candidate) continue;
    const detail = await fetchScoreById(candidate.osuScoreId);
    try { validateWarScore(detail, { osuId, beatmapId: Number(quest.beatmap_id), modRequirement: String(quest.mod_requirement), startsAt: active.starts_at, endsAt: active.ends_at }); }
    catch (error) { if (error instanceof GuildWarRuleError) continue; throw error; }
    await saveWarScore(cycleId, quest.id, userId, detail, false);
    imported++;
    await yieldToEventLoop();
  }
  return imported;
}

export async function publishWarMaps(cycleId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT starts_at,status,revealed_at FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
    if (!locked.rows[0] || locked.rows[0].status === 'POSTPONED' || phaseFor(new Date(locked.rows[0].starts_at)) !== 'REVEAL') throw new Error('Maps can only be revealed on Day 11.');
    if (locked.rows[0]?.revealed_at) throw new Error('War maps have already been published.');
    const approved = (await client.query("SELECT * FROM guild_war_trump_cards WHERE cycle_id=$1 AND status='APPROVED' ORDER BY kingdom, submitted_at, id", [cycleId])).rows;
    if (approved.length !== 8) throw new Error('Exactly 8 approved player trump cards are required.');
    const counts = new Map<string, number>();
    for (const card of approved) counts.set(card.kingdom, (counts.get(card.kingdom) ?? 0) + 1);
    if (KINGDOMS.some((kingdom) => counts.get(kingdom) !== 2)) throw new Error('Exactly 2 approved player maps are required from every kingdom.');
    const vipMaps = (await client.query("SELECT * FROM guild_war_vip_map_submissions WHERE cycle_id=$1 AND status='APPROVED' ORDER BY reviewed_at, submitted_at, id", [cycleId])).rows;
    if (vipMaps.length !== 2) throw new Error('Exactly 2 approved VIP maps are required before reveal.');
    await client.query('DELETE FROM guild_war_quests WHERE cycle_id=$1', [cycleId]);
    await client.query('DELETE FROM guild_war_maps WHERE cycle_id=$1', [cycleId]);
    const maps: string[] = [];
    let slot = 1;
    for (const card of approved) {
      const id = crypto.randomUUID(); maps.push(id);
      await client.query(`INSERT INTO guild_war_maps (id,cycle_id,slot,source,kingdom,difficulty_id,beatmap_id,beatmapset_id,mod_requirement,challenge_requirement,created_by) VALUES ($1,$2,$3,'PLAYER',$4,$5,$6,$7,$8,'{}',$9)`, [id,cycleId,slot++,card.kingdom,card.difficulty_id,card.beatmap_id,card.beatmapset_id,card.mod_requirement,card.reviewed_by]);
    }
    for (const vip of vipMaps) {
      const id = crypto.randomUUID(); maps.push(id);
      await client.query(`INSERT INTO guild_war_maps (id,cycle_id,slot,source,difficulty_id,beatmap_id,beatmapset_id,mod_requirement,challenge_requirement,created_by,vip_submission_id) VALUES ($1,$2,$3,'VIP',$4,$5,$6,$7,$8,$9,$10)`, [id,cycleId,slot++,vip.difficulty_id,vip.beatmap_id,vip.beatmapset_id,vip.mod_requirement,JSON.stringify(vip.challenge_requirement ?? {}),vip.supplier_user_id,vip.id]);
    }
    for (let i=0;i<maps.length;i++) await client.query('INSERT INTO guild_war_quests (id,cycle_id,map_id,quest_number,no_penalty) VALUES ($1,$2,$3,$4,true)', [crypto.randomUUID(),cycleId,maps[i],i+1]);
    await client.query("UPDATE guild_war_cycles SET status='MASCARA', revealed_at=now() WHERE id=$1", [cycleId]);
    const roster = await client.query('SELECT user_id FROM guild_war_participants WHERE cycle_id=$1 AND active=true', [cycleId]);
    for (const member of roster.rows) await notify(client, Number(member.user_id), 'WAR_SUMMONS', 'The war maps have been revealed. Report to the War Desk and prepare for battle.', { cycleId });
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

export async function reviewTrumpCard(cycleId: string, cardId: string, adminUserId: number, approved: boolean, note: string) {
  const client = await pool.connect();
  try {
  await client.query('BEGIN');
  const { rows: cycle } = await client.query('SELECT starts_at,status FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [cycleId]);
  if (!cycle[0]) throw new Error('War cycle not found.');
    if (['COMPLETED', 'POSTPONED'].includes(cycle[0].status) || phaseFor(new Date(cycle[0].starts_at)) !== 'REVIEW')
    throw new Error('Trump Cards can only be reviewed during the Review Phase.');
  const { rows } = await client.query(
    "UPDATE guild_war_trump_cards SET status=$3,reviewed_by=$4,reviewed_at=now(),review_note=$5 WHERE id=$1 AND cycle_id=$2 AND status='SUBMITTED' RETURNING *",
    [cardId,cycleId,approved ? 'APPROVED' : 'REJECTED',adminUserId,note],
  );
  if (!rows[0]) throw new Error('Trump card is unavailable for review.');
  await notify(client, Number(rows[0].user_id), 'WAR_TRUMP_VERDICT', `Your trump card was ${approved ? 'approved' : 'rejected'}. ${note}`, { cycleId, cardId, approved });
  await client.query('COMMIT');
  return rows[0];
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

export async function syncActiveWarScores() {
  const active = await getActiveWar();
  if (!active || active.phase !== 'MASCARA') return 0;
  const { rows: claimed } = await pool.query(
    `UPDATE guild_war_cycles
        SET last_score_sync_at = now()
      WHERE id = $1
        AND (last_score_sync_at IS NULL OR last_score_sync_at <= now() - interval '12 hours')
      RETURNING id`,
    [active.id],
  );
  if (!claimed[0]) return 0;

  const { rows } = await pool.query('SELECT user_id FROM guild_war_participants WHERE cycle_id=$1 AND active=true', [active.id]);
  let imported = 0;
  for (const row of rows) {
    try { imported += await syncWarScoresForUser(active.id, Number(row.user_id)); } catch (error) { console.error('[guild-war] score sync failed', row.user_id, error instanceof Error ? error.message : error); }
    await yieldToEventLoop();
  }
  return imported;
}

export async function notifyWarPhaseChanges() {
  const active = await getActiveWar();
  if (!active) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM guild_war_cycles WHERE id=$1 FOR UPDATE', [active.id]);
    const roster = await client.query('SELECT user_id FROM guild_war_participants WHERE cycle_id=$1 AND active=true', [active.id]);
    for (const member of roster.rows) {
      const previous = await client.query("SELECT id FROM guild_notifications WHERE user_id=$1 AND kind='WAR_SUMMONS' AND payload->>'cycleId'=$2 AND payload->>'phase'=$3 LIMIT 1", [member.user_id, active.id, active.phase]);
      if (!previous.rows.length) await notify(client, Number(member.user_id), 'WAR_SUMMONS', `The Kingdoms War has entered ${active.phase.toLowerCase()}. Report to the War Desk for your orders.`, { cycleId: active.id, phase: active.phase });
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

export async function recalculateWarScore(cycleId: string, db: PoolClient | typeof pool = pool) {
  const { rows: bonusesRows } = await db.query('SELECT placement, bonus FROM guild_war_placement_bonuses');
  const bonuses = new Map<number, number>(bonusesRows.map((r) => [Number(r.placement), Number(r.bonus)]));
  const { rows: quests } = await db.query('SELECT id FROM guild_war_quests WHERE cycle_id=$1', [cycleId]);
  for (const quest of quests) {
    const { rows } = await db.query(`SELECT id,category FROM guild_war_attempts WHERE quest_id=$1 ORDER BY CASE WHEN category='QUALIFIED' THEN 0 ELSE 1 END, score DESC, accuracy DESC, user_id ASC`, [quest.id]);
    for (let i=0;i<rows.length;i++) {
      const placement=i+1; const category=rows[i].category as 'QUALIFIED'|'ATTEMPT';
      await db.query('UPDATE guild_war_attempts SET placement=$2,war_score=$3 WHERE id=$1',[rows[i].id,placement,warScore(500,placement,category,bonuses)]);
    }
  }
}

function modsMatch(actual: string, required: string) {
  return warModsMatch(actual, required);
}

function qualifiesWar(score: { accuracy: number; maxCombo: number; misses: number; score?: number; pp?: number | null }, requirements: unknown) {
  const r = (requirements && typeof requirements === 'object') ? requirements as Record<string, unknown> : {};
  if (typeof r.minAccuracy === 'number' && score.accuracy < r.minAccuracy) return false;
  if (typeof r.accuracy === 'number' && score.accuracy < r.accuracy) return false;
  if (typeof r.minCombo === 'number' && score.maxCombo < r.minCombo) return false;
  if (typeof r.combo === 'number' && score.maxCombo < r.combo) return false;
  if (typeof r.maxMisses === 'number' && score.misses > r.maxMisses) return false;
  if (r.fullCombo === true && score.misses !== 0) return false;
  if (typeof r.minScore === 'number' && (score.score ?? 0) < r.minScore) return false;
  if (typeof r.minPp === 'number' && (score.pp ?? 0) < r.minPp) return false;
  return true;
}

function yieldToEventLoop() {
  return new Promise<void>((resolve) => setTimeout(resolve, WAR_SYNC_YIELD_MS));
}
