import { Router } from 'express';
import { listGateTests } from '../repos/guildGateTests.js';
import { configureGateTest } from '../services/guildGateTests.js';
import { GuildGateRuleError } from '../domain/beatmapHunts/gateTests.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  GuildRuleError,
  adminApproveFinalExam,
  adminOverrideHuntTier,
  adminSetPlayerRank,
  reconcileDueLoans,
} from '../services/beatmapHunts.js';
import { approveGuildRankReview, rejectGuildRankReview } from '../services/guildProgression.js';
import * as hunts from '../repos/beatmapHunts.js';
import * as guild from '../repos/guild.js';
import * as parties from '../repos/guildParties.js';
import { pool } from '../db.js';
import { fetchBeatmapAnyStatus } from '../services/osu.js';
import { notify } from '../services/guildNotifications.js';
import { createWarCycle, getActiveWar, listVipWarMapSubmissions, listWarChampionRewards, markWarChampionRewardAwarded, publishWarMaps, reviewTrumpCard, reviewVipWarMap, selectTopRoster } from '../services/guildWar.js';

const router = Router();
router.use(requireAdmin);

function parsePositiveInteger(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

router.get('/gate-tests', async (_req, res) => {
  try { res.json(await listGateTests()); } catch (error) { fail(res, error); }
});
router.put('/gate-tests/:rank', async (req, res) => {
  try { res.json(await configureGateTest(req.user!.id, req.params.rank, req.body ?? {})); } catch (error) { fail(res, error); }
});

function fail(res: any, error: unknown) {
  if (error instanceof GuildRuleError || error instanceof GuildGateRuleError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error('[admin/guild] request failed:', error);
  res.status(503).json({ error: 'Guild administration unavailable' });
}

router.get('/hunts', async (_req, res) => {
  try {
    res.json((await hunts.listAdminHunts()).map((row) => ({
      id: row.id,
      poster: { userId: row.poster_user_id, username: row.poster_username },
      tier: row.admin_tier ?? row.auto_tier,
      autoTier: row.auto_tier,
      adminTier: row.admin_tier,
      bountyDzp: Number(row.bounty_dzp),
      upgradeRequiredDzp: Number(row.upgrade_required_dzp),
      status: row.status,
      title: row.title,
      stars: Number(row.stars),
    })));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/hunts/:id/tier', async (req, res) => {
  try {
    const tier = String(req.body?.tier) as any;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    if (!['BEGINNER', 'ADVANCED', 'ELITE', 'LEGENDARY_MASTER'].includes(tier)) {
      res.status(400).json({ error: 'Invalid Guild poster row.' });
      return;
    }
    res.json(await adminOverrideHuntTier(req.user!.id, req.params.id, tier, reason));
  } catch (error) {
    fail(res, error);
  }
});

router.get('/reports', async (_req, res) => {
  try {
    res.json(await hunts.listReports('PENDING'));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/reports/:id/resolve', async (req, res) => {
  try {
    const status = req.body?.status as 'RESOLVED_BANNED' | 'RESOLVED_CLEARED';
    if (status !== 'RESOLVED_BANNED' && status !== 'RESOLVED_CLEARED') {
      res.status(400).json({ error: 'Invalid report resolution.' });
      return;
    }
    const ok = await hunts.resolveReport(req.params.id, status, req.user!.id, String(req.body?.note ?? '').slice(0, 1000));
    res.json({ ok });
  } catch (error) {
    fail(res, error);
  }
});

router.post('/players/:userId/rank', async (req, res) => {
  try {
    const rank = String(req.body?.rank) as any;
    if (!['IRON', 'COPPER', 'SILVER', 'GOLD', 'PLATINUM', 'MITHRIL', 'ORICHALCUM', 'ADAMANTITE'].includes(rank)) {
      res.status(400).json({ error: 'Invalid Guild rank.' });
      return;
    }
    const userId = parsePositiveInteger(req.params.userId);
    if (userId == null) { res.status(400).json({ error: 'Invalid player user ID.' }); return; }
    await adminSetPlayerRank(req.user!.id, userId, rank, String(req.body?.reason ?? ''));
    res.json({ ok: true });
  } catch (error) {
    fail(res, error);
  }
});

router.get('/rank-reviews', async (_req, res) => {
  try {
    res.json(await guild.listPendingRankReviews());
  } catch (error) {
    fail(res, error);
  }
});

router.post('/rank-reviews/:id/approve', async (req, res) => {
  try {
    res.json(await approveGuildRankReview(req.params.id, req.user!.id, String(req.body?.note ?? '')));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/rank-reviews/:id/reject', async (req, res) => {
  try {
    res.json(await rejectGuildRankReview(req.params.id, req.user!.id, String(req.body?.note ?? '')));
  } catch (error) {
    fail(res, error);
  }
});

router.get('/rank-rules', async (_req, res) => {
  try {
    res.json(await guild.listRankRules());
  } catch (error) {
    fail(res, error);
  }
});

router.post('/party-quest-templates', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const expBounty = Number(req.body?.expBounty);
    if (!title || !Number.isInteger(expBounty) || expBounty <= 0) {
      res.status(400).json({ error: 'Party Quest title and EXP bounty are required.' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const id = await parties.createPartyQuestTemplate(title, expBounty, client);
      await client.query('COMMIT');
      res.status(201).json({ id, title, expBounty });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  } catch (error) { fail(res, error); }
});

router.get('/party-expulsion-reviews', async (req, res) => {
  try {
    res.json(await parties.listGuildExpulsionReviews(
      typeof req.query.status === 'string' ? req.query.status : 'PENDING',
    ));
  } catch (error) { fail(res, error); }
});

router.post('/party-expulsion-reviews/:id/:decision', async (req, res) => {
  try {
    const decision = req.params.decision;
    if (!['MORE_DETAILS', 'APPROVED_EXPELLED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Invalid Guild expulsion review decision.' });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const review = await parties.lockGuildExpulsionReview(req.params.id, client);
      if (!review || review.status !== 'PENDING') {
        res.status(409).json({ error: 'That Guild expulsion review is no longer pending.' });
        await client.query('ROLLBACK');
        return;
      }
      if (decision === 'APPROVED_EXPELLED') {
        const party = await parties.lockParty(review.party_id, client);
        if (!party) throw new Error('Party not found.');
        const members = await parties.listMembers(review.party_id, client);
        const targetUserId = Number(review.target_user_id);
        if (!members.some((member) => Number(member.user_id) === targetUserId)) {
          res.status(409).json({ error: 'That expulsion review is stale because the target is no longer a party member.' });
          await client.query('ROLLBACK');
          return;
        }
        if (Number(party.leader_user_id) === targetUserId) {
          res.status(409).json({ error: 'That expulsion review is stale because the target is now the Party Leader.' });
          await client.query('ROLLBACK');
          return;
        }
        await parties.removeMember(review.party_id, targetUserId, client);
      }
      await parties.updateGuildExpulsionReview(
        req.params.id,
        decision as 'MORE_DETAILS' | 'APPROVED_EXPELLED' | 'REJECTED',
        req.user!.id,
        String(req.body?.note ?? '').slice(0, 2000),
        client,
      );
      await notify(
        client,
        Number(review.requested_by),
        'PARTY_EXPULSION_GUILD_REVIEW',
        decision === 'MORE_DETAILS'
          ? 'The Guild reviewed your expulsion request and requires more details.'
          : decision === 'APPROVED_EXPELLED'
            ? 'The Guild approved your expulsion request and removed the member.'
            : 'The Guild reviewed your expulsion request and did not approve the expulsion.',
        { reviewId: req.params.id, status: decision },
      );
      if (decision === 'APPROVED_EXPELLED') {
        await notify(
          client,
          Number(review.target_user_id),
          'PARTY_EXPULSION_RESULT',
          'The Guild approved the Party Leader expulsion request and you have been removed from the party.',
          { reviewId: req.params.id, status: decision },
        );
      }
      await client.query('COMMIT');
      res.json({ ok: true, status: decision });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  } catch (error) { fail(res, error); }
});

router.put('/rank-rules/:rank', async (req, res) => {
  try {
    const rank = String(req.params.rank) as any;
    if (!['IRON', 'COPPER', 'SILVER', 'GOLD', 'PLATINUM', 'MITHRIL', 'ORICHALCUM', 'ADAMANTITE'].includes(rank)) {
      res.status(400).json({ error: 'Invalid Guild rank.' }); return;
    }
    const minExp = req.body?.minExp === null ? null : Number(req.body?.minExp);
    const requiredHuntTier = req.body?.requiredHuntTier === null ? null : String(req.body?.requiredHuntTier);
    const requiredSuccesses = req.body?.requiredSuccesses === null ? null : Number(req.body?.requiredSuccesses);
    if ((minExp !== null && (!Number.isSafeInteger(minExp) || minExp < 0)) ||
        (requiredSuccesses !== null && (!Number.isSafeInteger(requiredSuccesses) || requiredSuccesses < 0)) ||
        (requiredHuntTier !== null && !['BEGINNER', 'ADVANCED', 'ELITE', 'LEGENDARY_MASTER'].includes(requiredHuntTier))) {
      res.status(400).json({ error: 'Guild rank rule values are invalid.' }); return;
    }
    await guild.updateRankRule(
      rank,
      minExp,
      requiredHuntTier as any,
      requiredSuccesses,
    );
    res.json({ ok: true });
  } catch (error) {
    fail(res, error);
  }
});

router.get('/tier-rules', async (_req, res) => {
  try { res.json(await guild.listTierRules()); } catch (error) { fail(res, error); }
});

router.put('/tier-rules/:tier', async (req, res) => {
  try {
    const tier = String(req.params.tier) as any;
    if (!['BEGINNER', 'ADVANCED', 'ELITE', 'LEGENDARY_MASTER'].includes(tier)) {
      res.status(400).json({ error: 'Invalid Guild hunt tier.' }); return;
    }
    const minStars = Number(req.body?.minStars);
    const minBountyDzp = Number(req.body?.minBountyDzp);
    if (!Number.isFinite(minStars) || minStars < 0 || !Number.isInteger(minBountyDzp) || minBountyDzp < 100) {
      res.status(400).json({ error: 'Tier thresholds are invalid.' }); return;
    }
    await guild.updateTierRule(tier, minStars, minBountyDzp);
    res.json({ ok: true });
  } catch (error) { fail(res, error); }
});

router.get('/exam/beatmap/:difficultyId', async (req, res) => {
  try {
    const difficultyId = Number(req.params.difficultyId);
    if (!Number.isInteger(difficultyId) || difficultyId <= 0) { res.status(400).json({ error: 'Invalid difficulty ID.' }); return; }
    const beatmap = await fetchBeatmapAnyStatus(difficultyId);
    res.json({
      difficultyId,
      beatmapId: beatmap.difficultyId,
      beatmapsetId: beatmap.beatmapsetId,
      title: beatmap.title,
      artist: beatmap.artist,
      difficultyName: beatmap.difficultyName,
      stars: beatmap.stars,
      cs: beatmap.cs,
      ar: beatmap.ar,
      od: beatmap.od,
      hp: beatmap.hp,
      maxCombo: beatmap.maxCombo,
      status: beatmap.mapStatus,
    });
  } catch (error) { fail(res, error); }
});

router.get('/exam/templates', async (_req, res) => {
  try {
    res.json(await guild.listExamTemplates());
  } catch (error) {
    fail(res, error);
  }
});

router.put('/exam/templates/:testNumber', async (req, res) => {
  try {
    const testNumber = Number(req.params.testNumber);
    if (!Number.isInteger(testNumber) || testNumber < 1 || testNumber > 6) {
      res.status(400).json({ error: 'Test number must be 1 through 6.' });
      return;
    }
    const difficultyId = parsePositiveInteger(req.body?.difficultyId);
    const rewardDzp = Number(req.body?.rewardDzp ?? 0);
    if (difficultyId == null || !Number.isSafeInteger(rewardDzp) || rewardDzp < 0) {
      res.status(400).json({ error: 'Exam template values are invalid.' }); return;
    }
    const rewardRank = req.body?.rewardRank === null ? null : String(req.body?.rewardRank);
    if (rewardRank !== null && !['IRON', 'COPPER', 'SILVER', 'GOLD', 'PLATINUM', 'MITHRIL', 'ORICHALCUM', 'ADAMANTITE'].includes(rewardRank)) {
      res.status(400).json({ error: 'Invalid exam reward rank.' }); return;
    }
    await guild.upsertExamTemplate(
      testNumber,
      difficultyId,
      req.body?.requirements && typeof req.body.requirements === 'object' ? req.body.requirements : {},
      rewardRank as any,
      rewardDzp,
    );
    res.json({ ok: true });
  } catch (error) {
    fail(res, error);
  }
});

router.get('/exam/reviews', async (_req, res) => {
  try {
    const { rows } = await import('../db.js').then((module) => module.pool.query(
      "SELECT e.id, e.user_id, u.username, e.highest_cleared_test, e.started_at, e.expires_at, e.status FROM guild_placement_exams e JOIN users u ON u.id = e.user_id WHERE e.status = 'PENDING_REVIEW' ORDER BY e.updated_at DESC",
    ));
    res.json(rows);
  } catch (error) {
    fail(res, error);
  }
});

router.post('/exam/reviews/:userId/approve', async (req, res) => {
  try {
    const userId = parsePositiveInteger(req.params.userId);
    const rank = String(req.body?.rank);
    if (userId == null || !['ORICHALCUM', 'ADAMANTITE'].includes(rank)) {
      res.status(400).json({ error: 'Invalid final exam approval.' }); return;
    }
    await adminApproveFinalExam(req.user!.id, userId, rank as any, String(req.body?.note ?? ''));
    res.json({ ok: true });
  } catch (error) {
    fail(res, error);
  }
});

router.post('/loans/reconcile', async (_req, res) => {
  try {
    res.json(await reconcileDueLoans());
  } catch (error) {
    fail(res, error);
  }
});

router.post('/war/cycles', async (req, res) => {
  try { res.status(201).json(await createWarCycle(new Date(String(req.body?.startsAt ?? '')))); }
  catch (error) { fail(res, error); }
});

router.post('/war/roster', async (_req, res) => {
  try { const active = await getActiveWar(); if (!active) { res.status(404).json({ error: 'No active war cycle.' }); return; } res.json(await selectTopRoster(active.id)); }
  catch (error) { fail(res, error); }
});

router.get('/war/trump-cards', async (_req, res) => {
  try {
    const active = await getActiveWar();
    if (!active) { res.json([]); return; }
    const { rows } = await import('../db.js').then((m) => m.pool.query('SELECT t.*,u.username FROM guild_war_trump_cards t JOIN users u ON u.id=t.user_id WHERE t.cycle_id=$1 ORDER BY t.kingdom,t.submitted_at', [active.id]));
    res.json(rows);
  } catch (error) { fail(res, error); }
});

router.post('/war/trump-cards/:id/review', async (req, res) => {
  try {
    const active = await getActiveWar();
    if (!active || active.phase !== 'REVIEW') { res.status(409).json({ error: 'Trump review is closed.' }); return; }
    res.json(await reviewTrumpCard(active.id, req.params.id, req.user!.id, req.body?.approved === true, String(req.body?.note ?? '').slice(0,1000)));
  } catch (error) { fail(res, error); }
});

router.post('/war/reveal', async (req, res) => {
  try {
    const active = await getActiveWar();
    if (!active) { res.status(404).json({ error: 'No active war cycle.' }); return; }
    await publishWarMaps(active.id);
    res.json({ ok: true });
  } catch (error) { fail(res, error); }
});

router.get('/war/vip-maps', async (req, res) => {
  try {
    res.json(await listVipWarMapSubmissions(typeof req.query.cycleId === 'string' ? req.query.cycleId : undefined));
  } catch (error) { fail(res, error); }
});

router.post('/war/vip-maps/:id/review', async (req, res) => {
  try {
    const active = await getActiveWar();
    if (!active || !['TRUMP', 'REVIEW'].includes(active.phase)) { res.status(409).json({ error: 'VIP map review is closed.' }); return; }
    res.json(await reviewVipWarMap(active.id, req.params.id, req.user!.id, req.body?.approved === true, String(req.body?.note ?? '')));
  } catch (error) { fail(res, error); }
});


router.get('/war/champion-rewards', async (_req, res) => {
  try { res.json(await listWarChampionRewards()); } catch (error) { fail(res, error); }
});

router.post('/war/champion-rewards/:id/award', async (req, res) => {
  try {
    res.json(await markWarChampionRewardAwarded(req.params.id, req.user!.id, String(req.body?.fulfillmentReference ?? '')));
  } catch (error) { fail(res, error); }
});

export default router;
