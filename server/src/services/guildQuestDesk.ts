import { pool } from '../db.js';
import * as hunts from '../repos/beatmapHunts.js';
import * as guild from '../repos/guild.js';
import { GuildRuleError } from './beatmapHunts.js';

export async function listQuestRewards(userId: number) {
  const { rows } = await pool.query(`
    SELECT h.id AS "huntId", h.title, h.cover_url AS "coverUrl", h.kingdom,
      r.bounty_dzp AS "bountyDzp", r.earned_at AS "earnedAt", r.claimed_at AS "claimedAt", r.credited_dzp AS "creditedDzp"
    FROM guild_quest_rewards r JOIN beatmap_hunts h ON h.id = r.hunt_id WHERE r.user_id = $1
    UNION ALL
    SELECT h.id, h.title, h.cover_url, h.kingdom, h.bounty_dzp, h.completed_at,
      COALESCE(l.created_at, h.completed_at), COALESCE(l.amount_dzp, 0)
    FROM beatmap_hunts h LEFT JOIN dzp_ledger l ON l.reference_id = 'hunt-payout:' || h.id::text
      AND l.user_id = $1 AND l.transaction_type = 'guild_hunt_payout'
    WHERE h.winner_user_id = $1 AND h.status = 'CLAIMED' AND h.escrowed_dzp = 0
      AND NOT EXISTS (SELECT 1 FROM guild_quest_rewards r WHERE r.hunt_id = h.id)
    ORDER BY "earnedAt" DESC`, [userId]);
  return rows.map((row) => ({ ...row, bountyDzp: Number(row.bountyDzp), creditedDzp: row.creditedDzp == null ? null : Number(row.creditedDzp) }));
}

export async function claimQuestReward(userId: number, huntId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(huntId)) throw new GuildRuleError('Invalid quest contract.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM guild_quest_rewards WHERE hunt_id = $1 AND user_id = $2 FOR UPDATE', [huntId, userId]);
    const reward = rows[0];
    if (!reward) throw new GuildRuleError('No claimable reward belongs to you for this quest.');
    if (reward.claimed_at) throw new GuildRuleError('This quest reward has already been claimed.');
    await client.query('SELECT user_id FROM user_guild_profiles WHERE user_id = $1 FOR UPDATE', [userId]);
    const loan = await guild.getActiveLoan(userId, client);
    const bounty = Number(reward.bounty_dzp);
    const repayment = loan && new Date(loan.due_at).getTime() <= Date.now()
      && (!loan.last_repayment_at || new Date(loan.last_repayment_at).getTime() <= Date.now() - 24 * 60 * 60 * 1000)
      ? Math.min(Number(loan.remaining_dzp), Math.floor(bounty * Number(loan.installment_percent) / 100)) : 0;
    const season = await hunts.getCurrentSeason(client);
    await hunts.insertLedger({ userId, season, amountDzp: bounty, transactionType: 'guild_hunt_payout', referenceId: 'hunt-payout:' + huntId, description: 'Claimed Guild quest bounty' }, client);
    if (loan && repayment > 0) {
      await hunts.insertLedger({ userId, season, amountDzp: -repayment, transactionType: 'guild_loan_repayment', referenceId: 'quest-repayment:' + huntId, description: 'Guild loan installment from claimed quest bounty' }, client);
      await guild.applyLoanRepayment(loan.id, repayment, client);
    }
    const creditedDzp = bounty - repayment;
    await client.query('UPDATE guild_quest_rewards SET claimed_at = now(), credited_dzp = $2 WHERE hunt_id = $1', [huntId, creditedDzp]);
    await client.query('COMMIT');
    return { bountyDzp: bounty, creditedDzp, repaymentDzp: repayment };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

export async function getKingdomLeaderboard(userId: number) {
  const { rows } = await pool.query(`
    SELECT p.user_id AS "userId", u.username, p.adventurer_name AS "adventurerName", p.kingdom,
      p.guild_rank AS rank, d.badge_asset AS "badgeAsset", p.guild_exp AS exp,
      COALESCE(earnings.dzp, 0) AS "dzpGained", COALESCE(wins.total, 0) AS "questsTakenDown",
      COALESCE(attempts.total, 0) AS "questsAttempted"
    FROM user_guild_profiles p JOIN users u ON u.id = p.user_id
    JOIN guild_rank_definitions d ON d.rank = p.guild_rank
    LEFT JOIN LATERAL (SELECT SUM(l.amount_dzp) AS dzp FROM dzp_ledger l
      WHERE l.user_id = p.user_id AND (l.transaction_type = 'guild_hunt_payout'
        OR (l.transaction_type = 'guild_loan_repayment' AND l.reference_id LIKE 'quest-repayment:%'))) earnings ON true
    LEFT JOIN LATERAL (SELECT COUNT(*) AS total FROM beatmap_hunts h WHERE h.winner_user_id = p.user_id AND h.status = 'CLAIMED') wins ON true
    LEFT JOIN LATERAL (SELECT COUNT(DISTINCT a.hunt_id) AS total FROM beatmap_hunt_attempts a WHERE a.user_id = p.user_id AND a.deleted_at IS NULL) attempts ON true
    WHERE p.onboarding_completed = true AND p.registration_status = 'ACTIVE' AND UPPER(TRIM(u.country_code)) = 'DZ'
      AND p.kingdom = (SELECT kingdom FROM user_guild_profiles WHERE user_id = $1)
    ORDER BY p.guild_exp DESC, d.rank_order DESC, p.user_id LIMIT 200`, [userId]);
  return rows.map((row) => ({ ...row, exp: Number(row.exp), dzpGained: Number(row.dzpGained), questsTakenDown: Number(row.questsTakenDown), questsAttempted: Number(row.questsAttempted), successRate: Number(row.questsAttempted) ? Math.min(100, Number(row.questsTakenDown) / Number(row.questsAttempted) * 100) : 0 }));
}
