/**
 * repo/players.ts
 *
 * Read-only queries for the public player profile page.
 *
 * Profile reads for the retained osu!DZ monthly challenge and rankings features.
 *
 * Country filter: reuses RANKING_COUNTRY = 'DZ' from repo/dzpp so the rule
 * is defined in exactly one place, matching the comment in dzpp.ts §820.
 *
 * osu_id is bigint in the DB. node-postgres returns bigint columns as strings
 * to avoid silent precision loss (same as dzpp.ts asPp and toApiRankingEntry).
 * The route handler converts with Number() before sending JSON.
 *
 * country_code is char(2) and Postgres blank-pads char columns. Every read
 * trims before comparing or returning (same as dzpp.ts RANKED_JOINS + toApiRankingEntry).
 */

import { pool } from '../db.js';
import { RANKING_COUNTRY } from './dzpp.js';

// ── Player profile ─────────────────────────────────────────────────────────

export interface PlayerProfileRow {
  user_id: number;
  /** bigint → string from node-postgres. Convert with Number() before JSON. */
  osu_id: string;
  username: string;
  /** char(2), may have trailing space — trim before use. */
  country_code: string;
  avatar_url: string | null;
  profile_banner_url: string | null;
  global_rank: number | null;
  /** All-time DZPP total among DZ players. 0 when no scored rounds. */
  dzpp: number;
  /**
   * Position in the all-time DZ leaderboard.
   * NULL when the player has no scored rounds (not in round_dzpp at all).
   */
  dzpp_rank: number | null;
  rounds_played: number;
  first_places: number;
  best_placement: number | null;
  qualified_score_total: string;
  challenge_plays: number;
  total_challenge_score: string;
  approved_beatmaps: number;
  votes_received: number;
}

/**
 * Resolves a username to a full public profile row.
 *
 * Returns null when no account with that username exists (the route sends 404).
 * Username matching is case-insensitive via lower().
 *
 * The DZPP rank is computed over DZ players only, using the same country filter
 * as listRankings / RANKED_JOINS in repo/dzpp.ts. A non-DZ player resolves
 * to a row but dzpp_rank is NULL because they are not in the ranked set.
 *
 * The CTE structure mirrors listRankings ('all-time' branch) so the rank value
 * here is the same number the leaderboard would show for this player.
 * No formula is recomputed: all values are read from round_dzpp.final_dzpp.
 */
async function getPlayerByLookup(
  lookupValue: string | number,
  lookupPredicate:
    | `lower(u.username) = lower($1)
       AND (SELECT COUNT(*) FROM users ux WHERE lower(ux.username) = lower($1)) = 1`
    | 'u.osu_id = $1',
): Promise<PlayerProfileRow | null> {
  const { rows } = await pool.query<PlayerProfileRow>(
    `WITH dz_totals AS (
       -- All-time DZPP totals for DZ players only, with rank.
       -- Mirrors the 'all-time' branch of listRankings in repo/dzpp.ts:
       --   same RANKED_JOINS, same SUM(final_dzpp), same RANK() OVER.
       SELECT
         d.user_id,
         SUM(d.final_dzpp)::int                                 AS dzpp,
         count(*)::int                                          AS rounds_played,
         count(*) FILTER (WHERE d.placement = 1)::int           AS first_places,
         min(d.placement)                                       AS best_placement,
         RANK() OVER (ORDER BY SUM(d.final_dzpp) DESC)::int     AS dzpp_rank
       FROM round_dzpp d
       JOIN rounds r ON r.id = d.round_id
       JOIN users  u ON u.id = d.user_id
       WHERE upper(trim(u.country_code)) = $2
       GROUP BY d.user_id
     )
     SELECT
       u.id                            AS user_id,
       u.osu_id::text                  AS osu_id,
       u.username,
       u.country_code,
       u.avatar_url,
       u.profile_banner_url,
       u.global_rank,
       COALESCE(t.dzpp, 0)             AS dzpp,
       t.dzpp_rank,
       COALESCE(t.rounds_played, 0)    AS rounds_played,
       COALESCE(t.first_places, 0)     AS first_places,
       t.best_placement,
       -- One row is the player's current imported score for a challenge beatmap.
       -- Count only rows whose stored qualification result is true: this is the
       -- number of challenge scores the player actually played and qualified on,
       -- not qualification points or qualified rounds.
       (SELECT COALESCE(SUM(cs.score), 0)::bigint FROM challenge_scores cs
         WHERE cs.user_id = u.id
           AND cs.qualified IS TRUE) AS qualified_score_total,
       (SELECT COUNT(*)::int FROM challenge_scores cs
         WHERE cs.user_id = u.id) AS challenge_plays,
       (SELECT COALESCE(SUM(cs.score), 0)::bigint FROM challenge_scores cs
         WHERE cs.user_id = u.id) AS total_challenge_score,
       (SELECT COUNT(*)::int FROM submissions s
         WHERE s.user_id = u.id AND s.status = 'approved') AS approved_beatmaps,
       (SELECT COUNT(*)::int FROM votes v
         JOIN submissions s ON s.id = v.submission_id
         WHERE s.user_id = u.id) AS votes_received
     FROM users u
     LEFT JOIN dz_totals t ON t.user_id = u.id
     WHERE ${lookupPredicate}
     LIMIT 1`,
    [lookupValue, RANKING_COUNTRY],
  );

  const row = rows[0];
  if (!row) return null;

  return row;
}

export async function getPlayerByUsername(username: string): Promise<PlayerProfileRow | null> {
  return getPlayerByLookup(
    username,
    `lower(u.username) = lower($1)
       AND (SELECT COUNT(*) FROM users ux WHERE lower(ux.username) = lower($1)) = 1`,
  );
}

export async function getPlayerByOsuId(osuId: number): Promise<PlayerProfileRow | null> {
  return getPlayerByLookup(osuId, 'u.osu_id = $1');
}

export async function getProfileBannerUrl(userId: number): Promise<string | null | undefined> {
  const { rows } = await pool.query<{ profile_banner_url: string | null }>(
    'SELECT profile_banner_url FROM users WHERE id = $1',
    [userId],
  );
  if (rows.length === 0) return undefined;
  return rows[0].profile_banner_url;
}

export async function updateProfileBannerUrl(userId: number, bannerUrl: string): Promise<void> {
  await pool.query(
    'UPDATE users SET profile_banner_url = $1 WHERE id = $2',
    [bannerUrl, userId],
  );
}

