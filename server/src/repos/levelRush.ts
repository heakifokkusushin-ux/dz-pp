import type { PoolClient } from 'pg';

export const CHALLENGE_WIN_LEVELS = 5;
export const DZPP_PER_LEVEL = 100;
export const LEVEL_50_REWARD = 'Four months of osu!supporter';
export const LEVEL_50_REWARD_LEVEL = 50;

export function calculatePlayerLevel(dzpp: number, challengeWins: number) {
  const safeDzpp = Math.max(0, dzpp);
  const baseLevel = Math.max(1, Math.floor(safeDzpp / DZPP_PER_LEVEL) + 1);
  const challengeWinLevels = Math.max(0, challengeWins) * CHALLENGE_WIN_LEVELS;
  const level = baseLevel + challengeWinLevels;
  const currentBase = (baseLevel - 1) * DZPP_PER_LEVEL;
  const nextBase = baseLevel * DZPP_PER_LEVEL;

  return {
    level,
    baseLevel,
    challengeWins: Math.max(0, challengeWins),
    challengeWinLevels,
    levelProgress: Math.min(1, Math.max(0, (dzpp - currentBase) / Math.max(1, nextBase - currentBase))),
    nextLevelDzpp: nextBase,
    level50Reward: level >= LEVEL_50_REWARD_LEVEL ? LEVEL_50_REWARD : null,
  };
}

/**
 * Claims the one-time Level Rush reward from finalized DZPP state.
 *
 * This must run on the same transaction client that writes round_dzpp and
 * round_dzpp_maps. The singleton primary key makes concurrent finalizations
 * race safely: the first transaction to insert the winner keeps it forever.
 * If several players cross level 50 in the same finalized round, the strongest
 * resulting progression wins, with user id as the final deterministic tie-break.
 */
export async function claimLevelRushWinner(client: PoolClient): Promise<number | null> {
  const { rows } = await client.query<{ winner_user_id: number }>(
    `WITH totals AS (
       SELECT user_id, COALESCE(SUM(final_dzpp), 0)::int AS dzpp
         FROM round_dzpp
        GROUP BY user_id
     ), wins AS (
       SELECT d.user_id, COUNT(DISTINCT d.round_id)::int AS challenge_wins
         FROM round_dzpp_maps d
         JOIN rounds r ON r.id = d.round_id
        WHERE d.placement = 1
          AND r.winning_submission_id IS NOT NULL
          AND d.submission_id = r.winning_submission_id
        GROUP BY d.user_id
     ), progression AS (
       SELECT u.id AS user_id,
              COALESCE(t.dzpp, 0)::int AS dzpp,
              COALESCE(w.challenge_wins, 0)::int AS challenge_wins,
              (GREATEST(1, FLOOR(COALESCE(t.dzpp, 0)::numeric / $1) + 1)
                + COALESCE(w.challenge_wins, 0) * $2)::int AS level
         FROM users u
         LEFT JOIN totals t ON t.user_id = u.id
         LEFT JOIN wins w ON w.user_id = u.id
     )
     INSERT INTO level_rush_winner (id, winner_user_id)
     SELECT 1, user_id
       FROM progression
      WHERE level >= $3
      ORDER BY level DESC, dzpp DESC, challenge_wins DESC, user_id ASC
      LIMIT 1
     ON CONFLICT (id) DO NOTHING
     RETURNING winner_user_id`,
    [DZPP_PER_LEVEL, CHALLENGE_WIN_LEVELS, LEVEL_50_REWARD_LEVEL],
  );

  return rows[0]?.winner_user_id ?? null;
}
