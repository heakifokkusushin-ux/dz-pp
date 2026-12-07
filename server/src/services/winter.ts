import { pool } from '../db.js';
import type { PoolClient } from 'pg';
import { compareWinterPlays, validateWinterRequirements, winterPlayQualifies, type WinterPlay, type WinterRequirements } from '../domain/winter.js';
import { fetchBeatmapAnyStatus, fetchScoreById, fetchUserScoresForDifficulty, ScoreNotFound, type OsuScore } from './osu.js';

type WinterUser = { id: number; osu_id: string | number };
type WinterDay = {
  id: string; edition_id: string; day_number: number; beatmap_id: string | null;
  beatmapset_id: string | null; title: string | null; artist: string | null; mapper: string | null;
  difficulty_name: string | null; cover_url: string | null; preview_url: string | null;
  stars: string | null; beatmap_max_combo: number | null; mod_requirement: string; requirements: WinterRequirements;
  publish_mode: 'automatic' | 'manual'; scheduled_at: Date; schedule_overridden: boolean;
  published_at: Date | null; status: 'draft' | 'published' | 'locked';
  current_leader_user_id: number | null; winner_user_id: number | null; winner_status: string;
};

function apiDay(day: WinterDay) {
  return {
    id: Number(day.id), dayNumber: day.day_number, beatmapId: day.beatmap_id === null ? null : Number(day.beatmap_id),
    beatmapsetId: day.beatmapset_id === null ? null : Number(day.beatmapset_id), title: day.title,
    artist: day.artist, mapper: day.mapper, difficultyName: day.difficulty_name,
    coverUrl: day.cover_url ?? '', previewUrl: day.preview_url ?? '', stars: day.stars === null ? null : Number(day.stars),
    modRequirement: day.mod_requirement, requirements: day.requirements,
    publishMode: day.publish_mode, scheduledAt: day.scheduled_at.toISOString(),
    scheduleOverridden: day.schedule_overridden,
    publishedAt: day.published_at?.toISOString() ?? null, status: day.status,
    winnerUserId: day.winner_user_id, winnerStatus: day.winner_status,
  };
}

function publicApiDay(day: WinterDay) {
  const result = apiDay(day);
  if (day.status !== 'draft') return result;
  return {
    ...result,
    beatmapId: null, beatmapsetId: null, title: null, artist: null, mapper: null,
    difficultyName: null, coverUrl: '', previewUrl: '', stars: null,
    modRequirement: '', requirements: { challengeRequirement: 'Top #1 Score' as const },
    publishMode: 'automatic' as const, scheduleOverridden: false, leaderboard: [],
  };
}

type WinterLeaderboardRow = {
  userId: number; score: string | number; accuracy: string | number;
  misses: number; maxCombo: number; mods: string; pp: number | string | null; qualified: boolean;
};

function positionWinterRows<T extends WinterLeaderboardRow>(rows: T[], day: WinterDay) {
  let position = 0;
  let previous: WinterPlay | null = null;
  return rows.map((row, index) => {
    const play: WinterPlay = {
      score: Number(row.score), accuracy: Number(row.accuracy), misses: row.misses,
      maxCombo: row.maxCombo, mods: row.mods,
    };
    if (!row.qualified) {
      position = index + 1;
      previous = null;
    } else {
      if (!previous || compareWinterPlays(play, previous, day.requirements?.challengeRequirement) !== 0) position = index + 1;
      previous = play;
    }
    return {
      ...row, score: Number(row.score), accuracy: Number(row.accuracy), position,
      winner: day.winner_user_id === row.userId,
    };
  });
}

async function discordConfig() {
  const { rows } = await pool.query('SELECT webhook_url, daily_release_enabled, provisional_standings_enabled, first_place_changes_enabled FROM winter_discord_config WHERE id = 1');
  return rows[0] as { webhook_url: string | null; daily_release_enabled: boolean; provisional_standings_enabled: boolean; first_place_changes_enabled: boolean };
}

async function sendDiscord(content: string, kind: 'daily' | 'standings' | 'leader' | 'test'): Promise<boolean> {
  try {
    const config = await discordConfig();
    const enabled = kind === 'test' || (kind === 'daily' ? config.daily_release_enabled : kind === 'standings' ? config.provisional_standings_enabled : config.first_place_changes_enabled);
    if (!enabled || !config.webhook_url) return false;
    const response = await fetch(config.webhook_url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });
    if (!response.ok) {
      console.error(`[winter] Discord webhook returned ${response.status}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error('[winter] Discord announcement failed:', error instanceof Error ? error.message : error);
    return false;
  }
}

type WinterDiscordKind = 'daily' | 'standings' | 'leader';

async function queueWinterDiscord(content: string, kind: WinterDiscordKind, client?: PoolClient) {
  const query = client ? client.query.bind(client) : pool.query.bind(pool);
  await query(
    'INSERT INTO winter_discord_outbox (notification_kind,content) VALUES ($1,$2)',
    [kind, content],
  );
}

/** Deliver queued Winter announcements with bounded retries. This queue is only
 * for Discord; player scores are never fetched by this worker. */
export async function deliverWinterDiscordOutbox(): Promise<void> {
  for (let sent = 0; sent < 10; sent++) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{
        id: string; notification_kind: WinterDiscordKind; content: string; attempts: number;
      }>(
        `SELECT id,notification_kind,content,attempts FROM winter_discord_outbox
         WHERE sent_at IS NULL AND attempts < 5 AND next_attempt_at <= now()
         ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1`,
      );
      const item = rows[0];
      if (!item) { await client.query('COMMIT'); break; }

      const { rows: configs } = await client.query<{
        webhook_url: string | null; daily_release_enabled: boolean;
        provisional_standings_enabled: boolean; first_place_changes_enabled: boolean;
      }>('SELECT webhook_url,daily_release_enabled,provisional_standings_enabled,first_place_changes_enabled FROM winter_discord_config WHERE id=1');
      const config = configs[0];
      const enabled = item.notification_kind === 'daily' ? config?.daily_release_enabled
        : item.notification_kind === 'standings' ? config?.provisional_standings_enabled
          : config?.first_place_changes_enabled;

      if (!config?.webhook_url) {
        // Keep the announcement queued until a webhook is configured. Marking
        // it sent here would permanently discard an otherwise valid release.
        await client.query('COMMIT');
        console.warn(`[winter] Discord announcement ${item.id} is queued; no webhook is configured`);
        break;
      }

      if (!enabled) {
        await client.query('UPDATE winter_discord_outbox SET sent_at=now() WHERE id=$1', [item.id]);
        await client.query('COMMIT');
        continue;
      }

      let failure: string | null = null;
      try {
        const response = await fetch(config.webhook_url, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: item.content, allowed_mentions: { parse: [] } }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) failure = `Discord webhook returned ${response.status}`;
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }

      if (failure === null) {
        await client.query('UPDATE winter_discord_outbox SET sent_at=now(),last_error=NULL WHERE id=$1', [item.id]);
        console.info(`[winter] Discord announcement ${item.id} (${item.notification_kind}) delivered`);
      } else {
        const attempts = item.attempts + 1;
        await client.query(
          `UPDATE winter_discord_outbox SET attempts=$2,last_error=$3,
           next_attempt_at=now() + ($4::integer * interval '1 minute') WHERE id=$1`,
          [item.id, attempts, failure.slice(0, 1000), Math.min(60, 2 ** attempts)],
        );
        console.error(`[winter] Discord delivery ${item.id} failed (${attempts}/5): ${failure}`);
      }
      await client.query('COMMIT');
      if (failure !== null) break;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }
}

async function addUpdate(editionId: string, dayId: string | null, type: string, content: string, discordKind?: 'daily' | 'standings' | 'leader') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO winter_updates (edition_id, day_id, update_type, content) VALUES ($1, $2, $3, $4)',
      [editionId, dayId, type, content],
    );
    if (discordKind) await queueWinterDiscord(content, discordKind, client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

function releaseMessage(day: WinterDay) {
  const requirement = day.requirements ?? {};
  const conditions = [
    day.mod_requirement && `Mods: ${day.mod_requirement}`,
    requirement.challengeRequirement && `Ranking: ${requirement.challengeRequirement}`,
    requirement.minAccuracy !== undefined && `Minimum accuracy: ${requirement.minAccuracy}%`,
    requirement.maxMisses !== undefined && `Maximum misses: ${requirement.maxMisses}`,
    requirement.minCombo !== undefined && `Minimum combo: ${requirement.minCombo}`,
    requirement.fullCombo && 'Full Combo required',
    ...(requirement.requiredMods ?? []).map((mod) => `Required mod: ${mod}`),
    ...(requirement.forbiddenMods ?? []).map((mod) => `Forbidden mod: ${mod}`),
  ].filter(Boolean);
  return `❄️ **osu!Winter — Day ${day.day_number} is available**\n**${day.artist} — ${day.title} [${day.difficulty_name}]**\nhttps://osu.ppy.sh/beatmaps/${day.beatmap_id}\n${conditions.join(' · ') || 'No additional requirements'}`;
}

async function publishDay(dayId: string, automaticOnly = false) {
  const client = await pool.connect();
  let day: WinterDay | null = null;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<WinterDay>(
      `UPDATE winter_days d SET status = 'published', published_at = now(), updated_at = now()
       FROM winter_editions e
       WHERE d.id = $1 AND d.edition_id=e.id AND e.status IN ('draft','live')
         AND d.status = 'draft' AND d.beatmap_id IS NOT NULL
         AND ($2::boolean = false OR d.publish_mode = 'automatic')
         AND NOT EXISTS (SELECT 1 FROM winter_days previous WHERE previous.edition_id=d.edition_id
                         AND previous.day_number<d.day_number AND previous.status='draft')
       RETURNING d.*`, [dayId, automaticOnly],
    );
    day = rows[0] ?? null;
    if (!day) { await client.query('ROLLBACK'); return null; }
    await client.query("UPDATE winter_editions SET status = 'live' WHERE id = $1 AND status = 'draft'", [day.edition_id]);
    if (day.day_number === 20) {
      await client.query("UPDATE winter_editions SET closes_at = $2::timestamptz + interval '24 hours' WHERE id = $1 AND closes_at IS NULL", [day.edition_id, day.published_at]);
    }
    await client.query(
      'INSERT INTO winter_updates (edition_id,day_id,update_type,content) VALUES ($1,$2,$3,$4)',
      [day.edition_id,day.id,'daily_release',releaseMessage(day)],
    );
    await queueWinterDiscord(releaseMessage(day), 'daily', client);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
  console.info(`[winter] published Day ${day.day_number} for edition ${day.edition_id}`);
  return day;
}

export async function publishDueWinterDays(): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT d.id FROM winter_days d JOIN winter_editions e ON e.id = d.edition_id
     WHERE e.status = 'live' AND d.status = 'draft' AND d.publish_mode = 'automatic'
       AND d.scheduled_at <= now() AND d.beatmap_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM winter_days previous WHERE previous.edition_id=d.edition_id
                       AND previous.day_number<d.day_number AND previous.status='draft')
     ORDER BY d.scheduled_at LIMIT 20`,
  );
  for (const row of rows) await publishDay(row.id, true);
  await closeExpiredWinterEditions();
  await deliverWinterDiscordOutbox();
}

export async function closeExpiredWinterEditions(): Promise<void> {
  const { rows: dueEditions } = await pool.query<{ id: string }>(
    "SELECT id FROM winter_editions WHERE status='live' AND closes_at<=now() ORDER BY id",
  );
  for (const edition of dueEditions) {
    const client = await pool.connect();
    let closed = false;
    try {
      await client.query('BEGIN');
      // Lock day rows before the edition row. Score synchronization takes the
      // same day-row lock, so a score sync either commits before this snapshot
      // or observes the locked day and is rejected.
      const { rows: days } = await client.query<WinterDay>(
        "SELECT * FROM winter_days WHERE edition_id=$1 AND status='published' ORDER BY day_number FOR UPDATE",
        [edition.id],
      );
      const { rows: editionRows } = await client.query(
        "SELECT id FROM winter_editions WHERE id=$1 AND status='live' AND closes_at<=now() FOR UPDATE",
        [edition.id],
      );
      if (!editionRows[0]) { await client.query('ROLLBACK'); continue; }
      for (const day of days) {
        const { rows: scores } = await client.query<{ user_id: number; score: string; accuracy: string; misses: number; max_combo: number; mods: string }>(
          'SELECT user_id, score, accuracy, misses, max_combo, mods FROM winter_scores WHERE day_id=$1 AND qualified=true', [day.id],
        );
        const ordering = day.requirements?.challengeRequirement;
        const ranked = scores.sort((a,b) => compareWinterPlays(
          { score:Number(a.score),accuracy:Number(a.accuracy),misses:a.misses,maxCombo:a.max_combo,mods:a.mods },
          { score:Number(b.score),accuracy:Number(b.accuracy),misses:b.misses,maxCombo:b.max_combo,mods:b.mods }, ordering,
        ));
        if (!ranked.length) {
          await client.query("UPDATE winter_days SET status='locked',winner_status='no_eligible_scores',winner_user_id=NULL,current_leader_user_id=NULL,updated_at=now() WHERE id=$1", [day.id]);
          continue;
        }
        const first=ranked[0];
        const second=ranked[1];
        const tied=Boolean(second && compareWinterPlays(
          { score:Number(first.score),accuracy:Number(first.accuracy),misses:first.misses,maxCombo:first.max_combo,mods:first.mods },
          { score:Number(second.score),accuracy:Number(second.accuracy),misses:second.misses,maxCombo:second.max_combo,mods:second.mods }, ordering,
        )===0);
        await client.query(
          `UPDATE winter_days SET status='locked',current_leader_user_id=$2,winner_user_id=$3,
           winner_status=$4,updated_at=now() WHERE id=$1`,
          [day.id,first.user_id,tied?null:first.user_id,tied?'needs_resolution':'resolved'],
        );
      }
      await client.query("UPDATE winter_editions SET status='completed',completed_at=now() WHERE id=$1", [edition.id]);
      await client.query(
        'INSERT INTO winter_updates (edition_id,update_type,content) VALUES ($1,$2,$3)',
        [edition.id,'admin','osu!Winter has closed. All daily leaderboards are now locked.'],
      );
      await client.query('COMMIT');
      closed = true;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
    if (closed) await publishFinalWinterResults(String(edition.id));
  }
}

async function syncPlayerDay(day: WinterDay, user: WinterUser): Promise<void> {
  if (!day.beatmap_id || !day.published_at || day.status !== 'published') return;
  const { rows: previousSync } = await pool.query<{ last_checked_at: Date }>(
    'SELECT last_checked_at FROM winter_score_syncs WHERE day_id=$1 AND user_id=$2', [day.id,user.id],
  );
  if (previousSync[0] && Date.now() - new Date(previousSync[0].last_checked_at).getTime() < 60_000) return;
  const requirements = validateWinterRequirements(day.requirements) ?? { challengeRequirement: 'Top #1 Score' as const };
  let scores: OsuScore[];
  try {
    scores = await fetchUserScoresForDifficulty(Number(day.beatmap_id), Number(user.osu_id), 'osu');
  } catch (error) {
    if (error instanceof ScoreNotFound) scores = [];
    else throw error;
  }

  const client = await pool.connect();
  let leaderMessage: string | null = null;
  try {
    await client.query('BEGIN');
    // Serialize score imports against event closing using the daily row lock.
    const { rows: lockedRows } = await client.query<WinterDay & { edition_status: string; closes_at: Date | null }>(
      `SELECT d.*,e.status AS edition_status,e.closes_at
       FROM winter_days d JOIN winter_editions e ON e.id=d.edition_id
       WHERE d.id=$1 FOR UPDATE OF d`, [day.id],
    );
    const current = lockedRows[0];
    if (!current || current.status !== 'published' || current.edition_status !== 'live') {
      await client.query('ROLLBACK');
      return;
    }
    const { rows: syncRows } = await client.query<{ last_checked_at: Date }>(
      'SELECT last_checked_at FROM winter_score_syncs WHERE day_id=$1 AND user_id=$2 FOR UPDATE', [day.id,user.id],
    );
    if (syncRows[0] && Date.now() - new Date(syncRows[0].last_checked_at).getTime() < 60_000) {
      await client.query('ROLLBACK');
      return;
    }
    await client.query(
      `INSERT INTO winter_score_syncs (day_id,user_id,last_checked_at) VALUES ($1,$2,now())
       ON CONFLICT (day_id,user_id) DO UPDATE SET last_checked_at=now()`, [day.id,user.id],
    );
    const publishedAt = new Date(current.published_at!).getTime();
    const closesAt = current.closes_at ? new Date(current.closes_at).getTime() : null;
    const eligible = scores.filter((play) => {
      const endedAt = play.endedAt ? new Date(play.endedAt).getTime() : Number.NaN;
      return play.osuUserId === Number(user.osu_id) && play.beatmapId === Number(day.beatmap_id) &&
        play.ruleset === 'osu' && play.passed && Number.isFinite(endedAt) && endedAt > publishedAt &&
        (closesAt === null || endedAt < closesAt) && play.osuScoreId > 0;
    });
    const candidates = eligible.map((play) => {
      const value: WinterPlay = { score: play.score, accuracy: play.accuracy, misses: play.misses, maxCombo: play.maxCombo, mods: play.mods };
      return { play, qualified: winterPlayQualifies(value, requirements, current.mod_requirement, current.beatmap_max_combo) };
    });
    candidates.sort((a,b) => {
      const qualification = Number(b.qualified) - Number(a.qualified);
      if (qualification) return qualification;
      const primary = compareWinterPlays(a.play,b.play,requirements.challengeRequirement);
      if (primary) return primary;
      return requirements.challengeRequirement === 'Best Accuracy' || requirements.challengeRequirement === 'Lowest Miss Count'
        ? b.play.score - a.play.score : b.play.accuracy - a.play.accuracy;
    });
    const best = candidates[0];
    if (best) {
      await client.query(
        `INSERT INTO winter_scores (day_id,user_id,osu_score_id,score,accuracy,misses,max_combo,mods,ended_at,qualified,pp,synced_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
         ON CONFLICT (day_id,user_id) DO UPDATE SET osu_score_id=EXCLUDED.osu_score_id,
         score=EXCLUDED.score,accuracy=EXCLUDED.accuracy,misses=EXCLUDED.misses,
         max_combo=EXCLUDED.max_combo,mods=EXCLUDED.mods,ended_at=EXCLUDED.ended_at,
         qualified=EXCLUDED.qualified,pp=EXCLUDED.pp,synced_at=now()`,
        [day.id,user.id,best.play.osuScoreId,best.play.score,best.play.accuracy,best.play.misses,
         best.play.maxCombo,best.play.mods || 'NM',best.play.endedAt,best.qualified,best.play.pp],
      );
    }
    const { rows: after } = await client.query<{ user_id: number; username: string; score: string; accuracy: string; misses: number; max_combo: number; mods: string }>(
      `SELECT s.user_id,u.username,s.score,s.accuracy,s.misses,s.max_combo,s.mods
       FROM winter_scores s JOIN users u ON u.id=s.user_id WHERE s.day_id=$1 AND s.qualified=true
       ORDER BY CASE WHEN $2='Best Accuracy' THEN s.accuracy END DESC,
       CASE WHEN $2='Lowest Miss Count' THEN s.misses END ASC,s.score DESC,s.accuracy DESC,s.synced_at ASC LIMIT 2`,
      [day.id,requirements.challengeRequirement ?? 'Top #1 Score'],
    );
    const first = after[0];
    const second = after[1];
    const tiedForFirst = Boolean(first && second && compareWinterPlays(
      {score:Number(first.score),accuracy:Number(first.accuracy),misses:first.misses,maxCombo:first.max_combo,mods:first.mods},
      {score:Number(second.score),accuracy:Number(second.accuracy),misses:second.misses,maxCombo:second.max_combo,mods:second.mods},
      requirements.challengeRequirement,
    ) === 0);
    // Keep the last uncontested leader through a tie so A -> B -> A changes
    // are announced, while a tie itself never creates a leader notification.
    if (!tiedForFirst) {
      const oldLeader = current.current_leader_user_id;
      const newLeader = first?.user_id ?? null;
      if (oldLeader !== newLeader) {
        await client.query('UPDATE winter_days SET current_leader_user_id=$2 WHERE id=$1', [day.id,newLeader]);
        const name = first?.username ?? 'No eligible leader';
        leaderMessage = `\u2744\uFE0F **osu!Winter - Day ${day.day_number} leaderboard update**\n${oldLeader === null ? 'A first eligible score has been recorded.' : 'The first-place position has changed.'} Current leader: **${name}**.`;
        await client.query(
          'INSERT INTO winter_updates (edition_id,day_id,update_type,content) VALUES ($1,$2,$3,$4)',
          [day.edition_id,day.id,'leader_change',leaderMessage],
        );
        await queueWinterDiscord(leaderMessage, 'leader', client);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export class WinterScoreError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type WinterScoreContext = {
  id: string; beatmap_id: string | null; published_at: Date | null; status: string;
  edition_status: string; closes_at: Date | null; day_number: number;
  edition_id: string; requirements: WinterRequirements; mod_requirement: string;
  beatmap_max_combo: number | null; current_leader_user_id: number | null;
};

async function winterScoreContext(dayId: string): Promise<WinterScoreContext> {
  const { rows } = await pool.query<WinterScoreContext>(
    `SELECT d.id,d.beatmap_id,d.published_at,d.status,d.day_number,d.edition_id,d.requirements,
            d.mod_requirement,d.beatmap_max_combo,d.current_leader_user_id,
            e.status AS edition_status,e.closes_at
     FROM winter_days d JOIN winter_editions e ON e.id=d.edition_id WHERE d.id=$1`, [dayId],
  );
  const day = rows[0];
  if (!day || !day.beatmap_id) throw new WinterScoreError('Winter day not found or no beatmap is configured.', 404);
  if (day.status !== 'published' || day.edition_status !== 'live' || !day.published_at ||
      (day.closes_at !== null && new Date(day.closes_at).getTime() <= Date.now())) {
    throw new WinterScoreError('This Winter challenge is not accepting score submissions.', 409);
  }
  return day;
}

function isWinterPlayInWindow(play: OsuScore, day: WinterScoreContext, osuId: number): boolean {
  const endedAt = play.endedAt ? new Date(play.endedAt).getTime() : Number.NaN;
  return play.osuUserId === osuId && play.beatmapId === Number(day.beatmap_id) &&
    (play.ruleset === 'osu' || play.ruleset === '0') && play.passed && Number.isFinite(endedAt) &&
    endedAt > new Date(day.published_at!).getTime() &&
    (day.closes_at === null || endedAt < new Date(day.closes_at).getTime()) && play.osuScoreId > 0;
}

export async function getWinterAvailableScores(dayId: string, user: WinterUser) {
  const day = await winterScoreContext(dayId);
  let scores: OsuScore[];
  try {
    scores = await fetchUserScoresForDifficulty(Number(day.beatmap_id), Number(user.osu_id), 'osu');
  } catch (error) {
    if (error instanceof ScoreNotFound) scores = [];
    else throw error;
  }
  return scores.filter((play) => isWinterPlayInWindow(play, day, Number(user.osu_id)))
    .sort((a,b) => {
      const requirements = validateWinterRequirements(day.requirements) ?? {};
      const aQualified = winterPlayQualifies(a, requirements, day.mod_requirement, day.beatmap_max_combo);
      const bQualified = winterPlayQualifies(b, requirements, day.mod_requirement, day.beatmap_max_combo);
      return Number(bQualified) - Number(aQualified) || compareWinterPlays(a,b,requirements.challengeRequirement);
    })
    .map((play) => ({ osuScoreId: play.osuScoreId, score: play.score, accuracy: play.accuracy,
      misses: play.misses, maxCombo: play.maxCombo, mods: play.mods, pp: play.pp,
      rank: play.rank, endedAt: play.endedAt }));
}

export async function importWinterScore(dayId: string, user: WinterUser, osuScoreId: number) {
  const initial = await winterScoreContext(dayId);
  let play: OsuScore;
  try { play = await fetchScoreById(osuScoreId); }
  catch (error) {
    if (error instanceof ScoreNotFound) throw new WinterScoreError('That osu! score ID was not found.', 404);
    throw error;
  }
  if (play.osuUserId !== Number(user.osu_id)) throw new WinterScoreError('That score does not belong to your osu! account.', 403);
  if (play.beatmapId !== Number(initial.beatmap_id)) throw new WinterScoreError('That score was not set on this Winter day\'s beatmap.', 422);
  if (play.ruleset !== 'osu') throw new WinterScoreError('Only osu! Standard scores can be imported.', 422);
  if (!play.passed) throw new WinterScoreError('Only passed scores can be imported.', 422);
  if (!isWinterPlayInWindow(play, initial, Number(user.osu_id))) {
    throw new WinterScoreError('That score must have been set after this day was published and before submissions closed.', 422);
  }

  const client = await pool.connect();
  let leaderMessage: string | null = null;
  let qualified = false;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<WinterScoreContext>(
      `SELECT d.id,d.beatmap_id,d.published_at,d.status,d.day_number,d.edition_id,d.requirements,
              d.mod_requirement,d.beatmap_max_combo,d.current_leader_user_id,
              e.status AS edition_status,e.closes_at
       FROM winter_days d JOIN winter_editions e ON e.id=d.edition_id
       WHERE d.id=$1 FOR UPDATE OF d`, [dayId],
    );
    const day = rows[0];
    if (!day || day.status !== 'published' || day.edition_status !== 'live' || !day.published_at ||
        (day.closes_at !== null && new Date(day.closes_at).getTime() <= Date.now()) ||
        !isWinterPlayInWindow(play, day, Number(user.osu_id))) {
      await client.query('ROLLBACK');
      throw new WinterScoreError('This Winter day is no longer accepting that score.', 409);
    }
    const requirements = validateWinterRequirements(day.requirements) ?? { challengeRequirement: 'Top #1 Score' as const };
    qualified = winterPlayQualifies(play, requirements, day.mod_requirement, day.beatmap_max_combo);
    await client.query(
      `INSERT INTO winter_scores (day_id,user_id,osu_score_id,score,accuracy,misses,max_combo,mods,ended_at,qualified,pp,synced_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
       ON CONFLICT (day_id,user_id) DO UPDATE SET osu_score_id=EXCLUDED.osu_score_id,
       score=EXCLUDED.score,accuracy=EXCLUDED.accuracy,misses=EXCLUDED.misses,
       max_combo=EXCLUDED.max_combo,mods=EXCLUDED.mods,ended_at=EXCLUDED.ended_at,
       qualified=EXCLUDED.qualified,pp=EXCLUDED.pp,synced_at=now()`,
      [dayId,user.id,play.osuScoreId,play.score,play.accuracy,play.misses,play.maxCombo,play.mods || 'NM',play.endedAt,qualified,play.pp],
    );
    await client.query(
      `INSERT INTO winter_score_syncs (day_id,user_id,last_checked_at) VALUES ($1,$2,now())
       ON CONFLICT (day_id,user_id) DO UPDATE SET last_checked_at=now()`, [dayId,user.id],
    );
    const { rows: leaders } = await client.query<{ user_id: number; username: string; score: string; accuracy: string; misses: number; max_combo: number; mods: string }>(
      `SELECT s.user_id,u.username,s.score,s.accuracy,s.misses,s.max_combo,s.mods
       FROM winter_scores s JOIN users u ON u.id=s.user_id WHERE s.day_id=$1 AND s.qualified=true
       ORDER BY CASE WHEN $2='Best Accuracy' THEN s.accuracy END DESC,
       CASE WHEN $2='Lowest Miss Count' THEN s.misses END ASC,s.score DESC,s.accuracy DESC,s.synced_at ASC LIMIT 2`,
      [dayId,requirements.challengeRequirement ?? 'Top #1 Score'],
    );
    const first = leaders[0], second = leaders[1];
    const tied = Boolean(first && second && compareWinterPlays(
      {score:Number(first.score),accuracy:Number(first.accuracy),misses:first.misses,maxCombo:first.max_combo,mods:first.mods},
      {score:Number(second.score),accuracy:Number(second.accuracy),misses:second.misses,maxCombo:second.max_combo,mods:second.mods}, requirements.challengeRequirement,
    ) === 0);
    if (!tied) {
      const newLeader = first?.user_id ?? null;
      if (day.current_leader_user_id !== newLeader) {
        await client.query('UPDATE winter_days SET current_leader_user_id=$2 WHERE id=$1', [dayId,newLeader]);
        leaderMessage = `❄️ **osu!Winter - Day ${day.day_number} leaderboard update**\n${day.current_leader_user_id === null ? 'A first eligible score has been recorded.' : 'The first-place position has changed.'} Current leader: **${first?.username ?? 'No eligible leader'}**.`;
        await client.query('INSERT INTO winter_updates (edition_id,day_id,update_type,content) VALUES ($1,$2,$3,$4)', [day.edition_id,dayId,'leader_change',leaderMessage]);
        await queueWinterDiscord(leaderMessage, 'leader', client);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
  return { ok: true as const, osuScoreId: play.osuScoreId, qualified, leaderMessage };
}

async function standings(editionId: string, includeManualOrder = true) {
  const { rows: days } = await pool.query<WinterDay>('SELECT * FROM winter_days WHERE edition_id = $1 AND status <> \'draft\' ORDER BY day_number', [editionId]);
  const totals = new Map<number, { userId: number; username: string; avatarUrl: string; wins: number; seconds: number; thirds: number; manualOrder: number | null }>();
  for (const day of days) {
    const { rows } = await pool.query<{ user_id: number; username: string; avatar_url: string | null; score: string; accuracy: string; misses: number; max_combo: number; mods: string }>(
      `SELECT s.user_id,u.username,u.avatar_url,s.score,s.accuracy,s.misses,s.max_combo,s.mods
       FROM winter_scores s JOIN users u ON u.id=s.user_id WHERE s.day_id=$1 AND s.qualified=true`, [day.id],
    );
    const ordering = day.requirements?.challengeRequirement;
    rows.sort((a,b) => compareWinterPlays(
      {score:Number(a.score),accuracy:Number(a.accuracy),misses:a.misses,maxCombo:a.max_combo,mods:a.mods},
      {score:Number(b.score),accuracy:Number(b.accuracy),misses:b.misses,maxCombo:b.max_combo,mods:b.mods}, ordering,
    ));
    const first = rows[0];
    const firstTieCount = first ? rows.filter((row) => compareWinterPlays(
      {score:Number(row.score),accuracy:Number(row.accuracy),misses:row.misses,maxCombo:row.max_combo,mods:row.mods},
      {score:Number(first.score),accuracy:Number(first.accuracy),misses:first.misses,maxCombo:first.max_combo,mods:first.mods}, ordering,
    ) === 0).length : 0;
    let place = 0;
    let previous: typeof rows[number] | null = null;
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      if (!previous || compareWinterPlays(
        {score:Number(row.score),accuracy:Number(row.accuracy),misses:row.misses,maxCombo:row.max_combo,mods:row.mods},
        {score:Number(previous.score),accuracy:Number(previous.accuracy),misses:previous.misses,maxCombo:previous.max_combo,mods:previous.mods}, ordering,
      ) !== 0) place = index + 1;
      previous = row;
      if (day.status === 'locked' && day.winner_status === 'resolved' && firstTieCount > 1) {
        const tiedWithFirst = compareWinterPlays(
          {score:Number(row.score),accuracy:Number(row.accuracy),misses:row.misses,maxCombo:row.max_combo,mods:row.mods},
          {score:Number(first!.score),accuracy:Number(first!.accuracy),misses:first!.misses,maxCombo:first!.max_combo,mods:first!.mods}, ordering,
        ) === 0;
        if (tiedWithFirst) place = row.user_id === day.winner_user_id ? 1 : 2;
        else place = index + 1;
      }
      // Overall Winter standings award only podium finishes. Keeping every
      // fourth-place score as a 0/0/0 row creates a meaningless tie group.
      if (place > 3) continue;
      let entry = totals.get(row.user_id);
      if (!entry) {
        entry = { userId: row.user_id, username: row.username, avatarUrl: row.avatar_url ?? '', wins: 0, seconds: 0, thirds: 0, manualOrder: null };
        totals.set(row.user_id, entry);
      }
      if (day.status === 'locked' && day.winner_status === 'resolved' && day.winner_user_id === row.user_id) entry.wins++;
      else if (day.status !== 'locked' && place === 1) entry.wins++;
      else if (place === 2) entry.seconds++;
      else if (place === 3) entry.thirds++;
    }
  }
  if (includeManualOrder) {
    const { rows: resolutions } = await pool.query<{ user_id: number; rank_order: number; wins: number; seconds: number; thirds: number }>(
      'SELECT user_id,rank_order,wins,seconds,thirds FROM winter_standing_resolutions WHERE edition_id=$1', [editionId],
    );
    for (const resolution of resolutions) {
      const entry = totals.get(resolution.user_id);
      if (entry && entry.wins === resolution.wins && entry.seconds === resolution.seconds && entry.thirds === resolution.thirds) entry.manualOrder = resolution.rank_order;
    }
  }
  return [...totals.values()].sort((a,b) => b.wins-a.wins || b.seconds-a.seconds || b.thirds-a.thirds ||
    (a.manualOrder ?? Number.MAX_SAFE_INTEGER) - (b.manualOrder ?? Number.MAX_SAFE_INTEGER) || a.username.localeCompare(b.username));
}

function hasUnresolvedOverallTies(board: Awaited<ReturnType<typeof standings>>) {
  const groups = new Map<string, typeof board>();
  for (const row of board) {
    const key = `${row.wins}:${row.seconds}:${row.thirds}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].some((group) => group.length > 1 && group.some((row) => row.manualOrder === null));
}

async function publishFinalWinterResults(editionId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: editions } = await client.query<{ id: string; name: string; final_results_announced_at: Date | null }>(
      "SELECT id,name,final_results_announced_at FROM winter_editions WHERE id=$1 AND status='completed' FOR UPDATE",
      [editionId],
    );
    const edition = editions[0];
    if (!edition || edition.final_results_announced_at) { await client.query('ROLLBACK'); return; }

    const { rows: pendingDays } = await client.query(
      "SELECT id FROM winter_days WHERE edition_id=$1 AND winner_status='needs_resolution' LIMIT 1",
      [editionId],
    );
    if (pendingDays.length) { await client.query('ROLLBACK'); return; }

    const board = await standings(editionId);
    if (hasUnresolvedOverallTies(board)) {
      await client.query('ROLLBACK');
      return;
    }

    const first = board[0];
    const { rows: dailyWinners } = await client.query<{ day_number: number; username: string | null; winner_status: string }>(
      `SELECT d.day_number,u.username,d.winner_status FROM winter_days d
       LEFT JOIN users u ON u.id=d.winner_user_id WHERE d.edition_id=$1 ORDER BY d.day_number`,
      [editionId],
    );
    const overall = board.slice(0, 5).map((row, index) =>
      `${index + 1}. ${row.username} — ${row.wins} wins, ${row.seconds} second places, ${row.thirds} third places`,
    );
    const daily = dailyWinners.map((day) =>
      `Day ${day.day_number}: ${day.username ?? (day.winner_status === 'no_eligible_scores' ? 'No eligible scores' : 'No winner')}`,
    );
    const content = [
      `❄️ **osu!Winter — ${edition.name} · Final results**`,
      first ? `**Overall champion: ${first.username}**` : '**No eligible overall scores were recorded.**',
      '', '**Final overall standings**', ...overall,
      '', '**Daily winners**', ...daily,
    ].join('\n');

    const { rows: marked } = await client.query(
      'UPDATE winter_editions SET final_results_announced_at=now() WHERE id=$1 AND final_results_announced_at IS NULL RETURNING id',
      [editionId],
    );
    if (marked.length) {
      await client.query(
        "INSERT INTO winter_updates (edition_id,update_type,content) VALUES ($1,'admin',$2)",
        [editionId, content],
      );
      await queueWinterDiscord(content, 'standings', client);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function getWinterDashboard(user: WinterUser | null) {
  await publishDueWinterDays();
  const { rows: editions } = await pool.query(
    `SELECT * FROM winter_editions WHERE status IN ('live','completed')
     ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, created_at DESC LIMIT 1`,
  );
  const edition = editions[0];
  if (!edition) return { edition: null, days: [], standings: [], updates: [] };
  const { rows: days } = await pool.query<WinterDay>('SELECT * FROM winter_days WHERE edition_id=$1 ORDER BY day_number', [edition.id]);
  if (user && edition.status === 'live') {
    const before = JSON.stringify((await standings(String(edition.id))).slice(0, 10));
    await pool.query(
      'UPDATE winter_editions SET last_standings_snapshot=$2::jsonb WHERE id=$1 AND last_standings_snapshot IS NULL',
      [edition.id,before],
    );
    for (const day of days) {
      try { await syncPlayerDay(day, user); }
      catch (error) { console.error(`[winter] score sync failed for day ${day.day_number}:`, error instanceof Error ? error.message : error); }
    }
    const after = JSON.stringify((await standings(String(edition.id))).slice(0, 10));
    const { rows: snapshotChanged } = await pool.query(
      `UPDATE winter_editions SET last_standings_snapshot=$2::jsonb
       WHERE id=$1 AND last_standings_snapshot IS DISTINCT FROM $2::jsonb RETURNING id`,
      [edition.id,after],
    );
    const { rows: stillLive } = snapshotChanged.length
      ? await pool.query("SELECT id FROM winter_editions WHERE id=$1 AND status='live'", [edition.id])
      : { rows: [] as Array<{ id: number }> };
    if (snapshotChanged.length && stillLive.length) {
      const rows = await standings(String(edition.id));
      const summary = rows.slice(0, 5).map((row, index) => `${index + 1}. ${row.username} — ${row.wins} wins, ${row.seconds} second places, ${row.thirds} third places`).join('\n');
      const message = `❄️ **osu!Winter — provisional overall standings**\n${summary || 'No eligible scores yet.'}\nThese standings are provisional and may change.`;
      await addUpdate(String(edition.id), null, 'provisional_standings', message, 'standings');
    }
  }
  const refreshed = await pool.query<WinterDay>('SELECT * FROM winter_days WHERE edition_id=$1 ORDER BY day_number', [edition.id]);
  const dayData = [];
  for (const day of refreshed.rows) {
    const { rows } = await pool.query<WinterLeaderboardRow & { osuId: string; username: string; avatarUrl: string; endedAt: Date | string }>(
      `SELECT s.user_id AS "userId", u.osu_id AS "osuId", u.username, u.avatar_url AS "avatarUrl",
       s.score::bigint AS score, s.accuracy::float AS accuracy, s.misses, s.max_combo AS "maxCombo",
       s.mods, s.pp::float AS pp, s.qualified, s.ended_at AS "endedAt"
       FROM winter_scores s JOIN users u ON u.id=s.user_id WHERE s.day_id=$1
       ORDER BY s.qualified DESC,
       CASE WHEN $2='Best Accuracy' THEN s.accuracy END DESC,
       CASE WHEN $2='Lowest Miss Count' THEN s.misses END ASC,
       s.score DESC, s.accuracy DESC, s.synced_at ASC`,
      [day.id, day.requirements?.challengeRequirement ?? 'Top #1 Score'],
    );
    dayData.push({ ...publicApiDay(day), leaderboard: positionWinterRows(rows, day) });
  }
  const [board, updates] = await Promise.all([
    standings(String(edition.id)),
    pool.query('SELECT id, day_id AS "dayId", update_type AS type, content, created_at AS "createdAt" FROM winter_updates WHERE edition_id=$1 ORDER BY created_at DESC LIMIT 30', [edition.id]),
  ]);
  const standingsFinal = edition.status === 'completed' &&
    days.every((day) => day.winner_status !== 'needs_resolution') && !hasUnresolvedOverallTies(board);
  return {
    edition: { id: Number(edition.id), name: edition.name, startDate: String(edition.start_date).slice(0,10), publishTime: String(edition.publish_time).slice(0,5), status: edition.status, closesAt: edition.closes_at?.toISOString?.() ?? edition.closes_at ?? null, standingsFinal },
    days: dayData,
    standings: board,
    updates: updates.rows.map((row) => ({ ...row, id: Number(row.id), dayId: row.dayId === null ? null : Number(row.dayId), createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt })),
  };
}

export async function createWinterEdition(input: { name: string; startDate: string; publishTime: string; createdBy: number }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO winter_editions (name,start_date,publish_time,created_by) VALUES ($1,$2,$3,$4) RETURNING id`,
      [input.name, input.startDate, input.publishTime, input.createdBy],
    );
    const editionId = rows[0].id;
    await client.query(
      `INSERT INTO winter_days (edition_id,day_number,scheduled_at)
       SELECT $1, day_number, (($2::date + (day_number - 1))::timestamp + $3::time) AT TIME ZONE 'Africa/Algiers'
       FROM generate_series(1,20) AS days(day_number)`,
      [editionId, input.startDate, input.publishTime],
    );
    await client.query('COMMIT');
    return Number(editionId);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function updateWinterEdition(editionId: string, input: { name: string; startDate: string; publishTime: string }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: dayRows } = await client.query<{ id: number; status: string }>(
      'SELECT id,status FROM winter_days WHERE edition_id=$1 ORDER BY day_number FOR UPDATE', [editionId],
    );
    const { rows: editionRows } = await client.query<{ id: number; status: string; start_date: string }>(
      "SELECT id,status,start_date FROM winter_editions WHERE id=$1 AND status IN ('draft','live') FOR UPDATE", [editionId],
    );
    if (!editionRows[0]) { await client.query('ROLLBACK'); return false; }
    const hasPublishedDays = dayRows.some((day) => day.status !== 'draft');
    const originalStartDate = String(editionRows[0].start_date).slice(0,10);
    if (hasPublishedDays && input.startDate !== originalStartDate) { await client.query('ROLLBACK'); return false; }
    await client.query('UPDATE winter_editions SET name=$2,start_date=$3,publish_time=$4 WHERE id=$1', [editionId,input.name,input.startDate,input.publishTime]);
    await client.query(
      `UPDATE winter_days SET scheduled_at=(( $2::date + (day_number - 1))::timestamp + $3::time) AT TIME ZONE 'Africa/Algiers'
       WHERE edition_id=$1 AND schedule_overridden=false AND status='draft'`,
      [editionId,input.startDate,input.publishTime],
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function updateWinterDay(dayId: string, input: {
  beatmapId: number; modRequirement: string; requirements: WinterRequirements;
  publishMode: 'automatic' | 'manual'; scheduledAt: Date; scheduleOverridden: boolean;
}) {
  const beatmap = await fetchBeatmapAnyStatus(input.beatmapId);
  if (beatmap.modeInt !== 0) throw new Error('Winter supports osu! Standard beatmaps only');
  const { rows } = await pool.query(
    `UPDATE winter_days d SET beatmap_id=$2,beatmapset_id=$3,title=$4,artist=$5,mapper=$6,
     difficulty_name=$7,cover_url=$8,preview_url=$9,stars=$10,beatmap_max_combo=$11,mod_requirement=$12,
     requirements=$13::jsonb,publish_mode=$14,scheduled_at=$15,schedule_overridden=$16,updated_at=now()
     FROM winter_editions e
     WHERE d.id=$1 AND d.edition_id=e.id AND d.status='draft'
       AND ($15::timestamptz AT TIME ZONE 'Africa/Algiers')::date = e.start_date + (d.day_number - 1)
       AND ($16::boolean OR ($15::timestamptz AT TIME ZONE 'Africa/Algiers')::time = e.publish_time)
     RETURNING d.id`,
    [dayId,input.beatmapId,beatmap.beatmapsetId,beatmap.title,beatmap.artist,beatmap.mapper,
     beatmap.difficultyName,beatmap.coverUrl,beatmap.previewUrl,beatmap.stars,beatmap.maxCombo,input.modRequirement,
     JSON.stringify(input.requirements),input.publishMode,input.scheduledAt,input.scheduleOverridden],
  );
  return rows.length > 0;
}

export async function publishWinterDayManually(dayId: string) { return publishDay(dayId, false); }

export async function resolveWinterWinner(dayId: string, userId: number, adminId: number) {
  const { rows: dayRows } = await pool.query<{ requirements: WinterRequirements }>('SELECT requirements FROM winter_days WHERE id=$1 AND status=\'locked\'', [dayId]);
  if (!dayRows[0]) return false;
  const ordering = dayRows[0].requirements?.challengeRequirement;
  const { rows } = await pool.query<{ user_id: number; score: string; accuracy: string; misses: number; max_combo: number; mods: string }>(
    `SELECT user_id,score,accuracy,misses,max_combo,mods FROM winter_scores WHERE day_id=$1 AND qualified=true
     ORDER BY CASE WHEN $2='Best Accuracy' THEN accuracy END DESC,
     CASE WHEN $2='Lowest Miss Count' THEN misses END ASC, score DESC, accuracy DESC`,
    [dayId, ordering ?? 'Top #1 Score'],
  );
  if (!rows.length || !rows.some((row) => row.user_id === userId)) return false;
  const topRow = [rows[0]];
  const { rows: chosen } = await pool.query<{ score: string; accuracy: string; misses: number; max_combo: number; mods: string }>('SELECT score,accuracy,misses,max_combo,mods FROM winter_scores WHERE day_id=$1 AND user_id=$2 AND qualified=true', [dayId,userId]);
  if (!topRow[0] || !chosen[0] || compareWinterPlays(
    {score:Number(topRow[0].score),accuracy:Number(topRow[0].accuracy),misses:topRow[0].misses,maxCombo:topRow[0].max_combo,mods:topRow[0].mods},
    {score:Number(chosen[0].score),accuracy:Number(chosen[0].accuracy),misses:chosen[0].misses,maxCombo:chosen[0].max_combo,mods:chosen[0].mods}, ordering,
  ) !== 0 || !rows.some((row) => row.user_id !== rows[0].user_id && compareWinterPlays(
    {score:Number(rows[0].score),accuracy:Number(rows[0].accuracy),misses:rows[0].misses,maxCombo:rows[0].max_combo,mods:rows[0].mods},
    {score:Number(row.score),accuracy:Number(row.accuracy),misses:row.misses,maxCombo:row.max_combo,mods:row.mods}, ordering,
  ) === 0)) return false;
  const updated = await pool.query(
    `UPDATE winter_days SET winner_user_id=$2,winner_status='resolved',winner_resolved_by=$3,winner_resolved_at=now()
     WHERE id=$1 AND status='locked' AND winner_status='needs_resolution' RETURNING edition_id,day_number`, [dayId,userId,adminId],
  );
  if (!updated.rows[0]) return false;
  const { rows: userRows } = await pool.query<{ username: string }>('SELECT username FROM users WHERE id=$1',[userId]);
  await addUpdate(String(updated.rows[0].edition_id), dayId, 'admin', `❄️ osu!Winter Day ${updated.rows[0].day_number} winner resolved: **${userRows[0]?.username ?? 'Player'}**.`);
  await publishFinalWinterResults(String(updated.rows[0].edition_id));
  return true;
}

export async function resolveWinterStandingTie(editionId: string, orderedUserIds: number[], adminId: number) {
  if (orderedUserIds.length < 2 || new Set(orderedUserIds).size !== orderedUserIds.length) return false;
  const { rows: editionRows } = await pool.query("SELECT id FROM winter_editions WHERE id=$1 AND status='completed'", [editionId]);
  if (!editionRows[0]) return false;
  const { rows: pendingDailyTies } = await pool.query("SELECT id FROM winter_days WHERE edition_id=$1 AND winner_status='needs_resolution' LIMIT 1", [editionId]);
  if (pendingDailyTies.length) return false;
  const base = await standings(editionId, false);
  const selected = orderedUserIds.map((id) => base.find((entry) => entry.userId === id));
  if (selected.some((entry) => !entry)) return false;
  const first = selected[0]!;
  if (selected.some((entry) => entry!.wins !== first.wins || entry!.seconds !== first.seconds || entry!.thirds !== first.thirds)) return false;
  const fullTieGroup = base.filter((entry) => entry.wins === first.wins && entry.seconds === first.seconds && entry.thirds === first.thirds);
  if (fullTieGroup.length !== orderedUserIds.length || fullTieGroup.some((entry) => !orderedUserIds.includes(entry.userId))) return false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM winter_standing_resolutions WHERE edition_id=$1 AND wins=$2 AND seconds=$3 AND thirds=$4', [editionId,first.wins,first.seconds,first.thirds]);
    for (const [index,userId] of orderedUserIds.entries()) {
      await client.query(
        `INSERT INTO winter_standing_resolutions (edition_id,user_id,wins,seconds,thirds,rank_order,resolved_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [editionId,userId,first.wins,first.seconds,first.thirds,index+1,adminId],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
  await addUpdate(editionId, null, 'admin', `❄️ osu!Winter overall standings tie resolved by an administrator.`);
  await publishFinalWinterResults(editionId);
  return true;
}

export async function saveWinterDiscordConfig(input: { webhookUrl: string | null; clearWebhook?: boolean; dailyReleaseEnabled: boolean; provisionalStandingsEnabled: boolean; firstPlaceChangesEnabled: boolean }) {
  await pool.query(
    `UPDATE winter_discord_config SET webhook_url=CASE WHEN $5::boolean THEN NULL WHEN $1::text IS NOT NULL THEN $1::text ELSE webhook_url END,
     daily_release_enabled=$2,provisional_standings_enabled=$3,first_place_changes_enabled=$4,updated_at=now() WHERE id=1`,
    [input.webhookUrl,input.dailyReleaseEnabled,input.provisionalStandingsEnabled,input.firstPlaceChangesEnabled,input.clearWebhook === true],
  );
}

export async function getWinterDiscordConfig() {
  const config = await discordConfig();
  return { configured: Boolean(config.webhook_url), dailyReleaseEnabled: config.daily_release_enabled, provisionalStandingsEnabled: config.provisional_standings_enabled, firstPlaceChangesEnabled: config.first_place_changes_enabled };
}

export async function getWinterAdminData() {
  const [editions, config] = await Promise.all([
    pool.query("SELECT id,name,to_char(start_date,'YYYY-MM-DD') AS start_date,publish_time,status,closes_at,created_at FROM winter_editions ORDER BY created_at DESC"),
    getWinterDiscordConfig(),
  ]);
  const allDays = await pool.query<WinterDay>('SELECT * FROM winter_days ORDER BY edition_id DESC,day_number');
  const editionData = await Promise.all(editions.rows.map(async (edition) => ({
      id: Number(edition.id), name: edition.name, startDate: String(edition.start_date).slice(0,10),
      publishTime: String(edition.publish_time).slice(0,5), status: edition.status,
      closesAt: edition.closes_at?.toISOString?.() ?? edition.closes_at ?? null,
      standings: await standings(String(edition.id)),
      standingsFinal: edition.status === 'completed' && !(await pool.query("SELECT id FROM winter_days WHERE edition_id=$1 AND winner_status='needs_resolution' LIMIT 1", [edition.id])).rows.length,
      days: await Promise.all(allDays.rows.filter((day) => String(day.edition_id) === String(edition.id)).map(async (day) => ({
        ...apiDay(day), leaderboard: await winterDayLeaderboard(day),
      }))),
    })));
  return {
    editions: editionData,
    discord: config,
  };
}

async function winterDayLeaderboard(day: WinterDay) {
  const { rows } = await pool.query<WinterLeaderboardRow & { osuId: string; username: string; avatarUrl: string; endedAt: Date | string }>(
    `SELECT s.user_id AS "userId",u.osu_id AS "osuId",u.username,u.avatar_url AS "avatarUrl",
     s.score::bigint AS score,s.accuracy::float AS accuracy,s.misses,s.max_combo AS "maxCombo",
     s.mods,s.pp::float AS pp,s.qualified,s.ended_at AS "endedAt"
     FROM winter_scores s JOIN users u ON u.id=s.user_id WHERE s.day_id=$1
     ORDER BY s.qualified DESC,
     CASE WHEN $2='Best Accuracy' THEN s.accuracy END DESC,
     CASE WHEN $2='Lowest Miss Count' THEN s.misses END ASC,
     s.score DESC,s.accuracy DESC,s.synced_at ASC`,
    [day.id,day.requirements?.challengeRequirement ?? 'Top #1 Score'],
  );
  return positionWinterRows(rows, day);
}

export async function getWinterUpdates() {
  const { rows: editions } = await pool.query("SELECT id FROM winter_editions WHERE status IN ('live','completed') ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, created_at DESC LIMIT 1");
  if (!editions[0]) return [];
  const { rows } = await pool.query(
    'SELECT id,day_id AS "dayId",update_type AS type,content,created_at AS "createdAt" FROM winter_updates WHERE edition_id=$1 ORDER BY created_at DESC LIMIT 8',
    [editions[0].id],
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), dayId: row.dayId === null ? null : Number(row.dayId), createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt }));
}

export async function getWinterRankings() {
  const { rows: editions } = await pool.query("SELECT id,name,to_char(start_date,'YYYY-MM-DD') AS start_date,publish_time,status,closes_at FROM winter_editions WHERE status IN ('live','completed') ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, created_at DESC LIMIT 1");
  if (!editions[0]) return { edition: null, standings: [] };
  const edition = editions[0];
  const { rows: pending } = await pool.query("SELECT id FROM winter_days WHERE edition_id=$1 AND winner_status='needs_resolution' LIMIT 1", [edition.id]);
  const board = await standings(String(edition.id));
  return {
    edition: { id: Number(edition.id), name: edition.name, startDate: String(edition.start_date).slice(0,10), publishTime: String(edition.publish_time).slice(0,5), status: edition.status, closesAt: edition.closes_at?.toISOString?.() ?? edition.closes_at ?? null, standingsFinal: edition.status === 'completed' && pending.length === 0 && !hasUnresolvedOverallTies(board) },
    standings: board,
  };
}

export async function activateWinterEdition(editionId: string) {
  const { rows: existing } = await pool.query<{ id: string }>("SELECT id FROM winter_editions WHERE status='live' AND id<>$1", [editionId]);
  if (existing.length) return { ok: false as const, error: 'Another osu!Winter edition is already live.' };
  const { rows: missing } = await pool.query<{ count: string }>(
    'SELECT count(*)::text AS count FROM winter_days WHERE edition_id=$1 AND beatmap_id IS NULL', [editionId],
  );
  if (!missing.length) return { ok: false as const, error: 'Edition not found.' };
  if (Number(missing[0].count) > 0) return { ok: false as const, error: `Configure all 20 daily beatmaps before activating (${missing[0].count} remaining).` };
  const { rows } = await pool.query("UPDATE winter_editions SET status='live' WHERE id=$1 AND status='draft' RETURNING id", [editionId]);
  return rows.length ? { ok: true as const } : { ok: false as const, error: 'This edition is not a draft.' };
}

export async function sendWinterTestMessage() {
  const config = await discordConfig();
  if (!config.webhook_url) return 'missing' as const;
  return await sendDiscord('❄️ **osu!Winter** — Discord webhook test successful.', 'test') ? 'sent' as const : 'failed' as const;
}

export async function sendWinterPreview(dayId: string | null, kind: 'daily' | 'standings' | 'leader') {
  if (kind === 'daily' && dayId) {
    const { rows } = await pool.query<WinterDay>('SELECT * FROM winter_days WHERE id=$1',[dayId]);
    return rows[0] ? releaseMessage(rows[0]) : null;
  }
  if (kind === 'leader' && dayId) {
    const { rows } = await pool.query<WinterDay>('SELECT * FROM winter_days WHERE id=$1',[dayId]);
    if (!rows[0]) return null;
    const leader = rows[0].current_leader_user_id
      ? await pool.query<{ username: string }>('SELECT username FROM users WHERE id=$1',[rows[0].current_leader_user_id])
      : { rows: [] as Array<{ username: string }> };
    return `\u2744\uFE0F **osu!Winter - Day ${rows[0].day_number} leaderboard update**\nThe first-place position has changed. Current leader: **${leader.rows[0]?.username ?? 'No eligible leader'}**.`;
  }
  const { rows: editions } = await pool.query("SELECT id FROM winter_editions WHERE status IN ('live','completed') ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, created_at DESC LIMIT 1");
  const board = editions[0] ? await standings(String(editions[0].id)) : [];
  const summary = board.slice(0,5).map((row,index) => `${index+1}. ${row.username} - ${row.wins} wins, ${row.seconds} second places, ${row.thirds} third places`).join('\n');
  return `\u2744\uFE0F **osu!Winter - provisional overall standings**\n${summary || 'No eligible scores yet.'}\nThese standings are provisional and may change.`;
}

export async function sendWinterAdminAnnouncement(editionId: string, content: string) {
  await addUpdate(editionId, null, 'admin', content);
  await sendDiscord(content, 'test');
}

