import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { requireGuildMember } from '../middleware/guildAccess.js';
import {
  GuildRuleError,
  cashOutExam,
  expireExam,
  getGuildProfile,
  getPlacementExam,
  importPlacementExamScore,
  registerIron,
  startPlacementExam,
  completeGuildOnboarding,
  getGuildKingdoms,
  getGuildKingdom,
  travelToKingdom,
} from '../services/beatmapHunts.js';
import * as guild from '../repos/guild.js';
import { claimQuestReward, getKingdomLeaderboard, listQuestRewards } from '../services/guildQuestDesk.js';
import { getGateTestStatus, importGateTestScore } from '../services/guildGateTests.js';
import { GuildGateRuleError } from '../domain/beatmapHunts/gateTests.js';
import { GuildPartyRuleError, acceptPartyQuest, createAdventurerParty, decidePartyJoinRequest, getPartyDashboard, joinAdventurerParty, leaveAdventurerParty, openExpulsionMeeting, provideGuildExpulsionReviewDetails, requestGuildExpulsionReview, resolveExpulsionMeeting, resolveLeadershipElection, resolvePartyQuest, voteOnExpulsionMeeting, voteOnLeadershipElection } from '../services/guildParties.js';
import { getActiveWar, getWarBoard, submitTrumpCard, submitVipWarMap, syncWarScoresForUser, useWarSummons, hasWarSummons, importWarQuestScore, loadWarQuestScore, GuildWarRuleError, WAR_PRIMARY_VIP_SUPPLIER_OSU_ID } from '../services/guildWar.js';

const router = Router();

function parsePositiveInteger(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

router.get('/gate-test', requireAuth, async (req, res) => {
  try { res.json(await getGateTestStatus(req.user!.id)); } catch (error) { fail(res, error); }
});
router.post('/gate-test/import', requireGuildMember, async (req, res) => {
  try { res.json(await importGateTestScore(req.user!.id, String(req.body?.score ?? ''))); } catch (error) { fail(res, error); }
});

router.get('/leaderboard', requireAuth, async (req, res) => {
  try { res.json(await getKingdomLeaderboard(req.user!.id)); } catch (error) { fail(res, error); }
});
router.get('/quests', requireAuth, async (req, res) => {
  try { res.json(await listQuestRewards(req.user!.id)); } catch (error) { fail(res, error); }
});
router.post('/quests/:huntId/claim', requireGuildMember, async (req, res) => {
  try { res.json(await claimQuestReward(req.user!.id, req.params.huntId)); } catch (error) { fail(res, error); }
});

function fail(res: any, error: unknown) {
  if (error instanceof GuildRuleError || error instanceof GuildPartyRuleError || error instanceof GuildWarRuleError || error instanceof GuildGateRuleError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error('[guild] request failed:', error);
  res.status(503).json({ error: 'Guild service unavailable' });
}

router.post('/parties', requireGuildMember, async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    res.status(201).json(await createAdventurerParty(req.user!.id, name));
  } catch (error) { fail(res, error); }
});

router.get('/party', requireAuth, async (req, res) => {
  try { res.json(await getPartyDashboard(req.user!.id)); }
  catch (error) { fail(res, error); }
});

router.post('/parties/:id/join', requireGuildMember, async (req, res) => {
  try {
    res.json(await joinAdventurerParty(req.user!.id, req.params.id));
  } catch (error) { fail(res, error); }
});

router.post('/party/leave', requireGuildMember, async (req, res) => {
  try { res.json(await leaveAdventurerParty(req.user!.id)); } catch (error) { fail(res, error); }
});

router.post('/parties/:id/join-requests/:requestId/decision', requireGuildMember, async (req, res) => {
  try {
    const decision = req.body?.decision === 'ACCEPTED' ? 'ACCEPTED' : req.body?.decision === 'REJECTED' ? 'REJECTED' : null;
    if (!decision) { res.status(400).json({ error: 'Invalid join request decision.' }); return; }
    res.json(await decidePartyJoinRequest(req.user!.id, req.params.requestId, decision));
  } catch (error) { fail(res, error); }
});

router.post('/parties/:id/expulsion-review', requireGuildMember, async (req, res) => {
  try {
    const targetUserId = parsePositiveInteger(req.body?.targetUserId);
    if (targetUserId == null) { res.status(400).json({ error: 'Invalid target user ID.' }); return; }
    res.status(201).json(await requestGuildExpulsionReview(
      req.user!.id,
      req.params.id,
      targetUserId,
      typeof req.body?.cause === 'string' ? req.body.cause : '',
    ));
  } catch (error) { fail(res, error); }
});

router.post('/party/expulsion-reviews/:reviewId/details', requireGuildMember, async (req, res) => {
  try {
    res.json(await provideGuildExpulsionReviewDetails(
      req.user!.id,
      req.params.reviewId,
      typeof req.body?.details === 'string' ? req.body.details : '',
    ));
  } catch (error) { fail(res, error); }
});

router.post('/parties/:id/expulsion-meetings', requireGuildMember, async (req, res) => {
  try {
    const targetUserId = parsePositiveInteger(req.body?.targetUserId);
    if (targetUserId == null) { res.status(400).json({ error: 'Invalid target user ID.' }); return; }
    res.status(201).json(await openExpulsionMeeting(req.user!.id, req.params.id, targetUserId));
  } catch (error) { fail(res, error); }
});

router.post('/party/expulsion-meetings/:meetingId/vote', requireGuildMember, async (req, res) => {
  try {
    const choice = req.body?.choice;
    if (!['EXPEL', 'KEEP', 'NOT_MY_BUSINESS'].includes(choice)) { res.status(400).json({ error: 'Invalid expulsion vote.' }); return; }
    res.json(await voteOnExpulsionMeeting(req.user!.id, req.params.meetingId, choice));
  } catch (error) { fail(res, error); }
});

router.post('/party/expulsion-meetings/:meetingId/resolve', requireGuildMember, async (req, res) => {
  try { res.json(await resolveExpulsionMeeting(req.user!.id, req.params.meetingId)); } catch (error) { fail(res, error); }
});

router.post('/party/leadership-elections/:electionId/vote', requireGuildMember, async (req, res) => {
  try {
    const candidateUserId = parsePositiveInteger(req.body?.candidateUserId);
    if (candidateUserId == null) { res.status(400).json({ error: 'Invalid candidate user ID.' }); return; }
    res.json(await voteOnLeadershipElection(req.user!.id, req.params.electionId, candidateUserId));
  }
  catch (error) { fail(res, error); }
});

router.post('/party/leadership-elections/:electionId/resolve', requireGuildMember, async (req, res) => {
  try { res.json(await resolveLeadershipElection(req.user!.id, req.params.electionId)); }
  catch (error) { fail(res, error); }
});

router.post('/parties/:id/quests', requireGuildMember, async (req, res) => {
  try {
    const templateId = typeof req.body?.templateId === 'string' ? req.body.templateId : '';
    res.status(201).json(await acceptPartyQuest(req.user!.id, req.params.id, templateId));
  } catch (error) { fail(res, error); }
});

router.post('/party-quests/:id/resolve', requireGuildMember, async (req, res) => {
  try {
    const results = Array.isArray(req.body?.results) ? req.body.results : [];
    res.json(await resolvePartyQuest(req.user!.id, req.params.id, results.map((result: any) => ({
      userId: Number(result.userId),
      attemptId: result.attemptId == null ? null : String(result.attemptId),
      outcome: result.outcome === 'ACTIVE' ? 'ACTIVE' : 'LEECH',
    }))));
  } catch (error) { fail(res, error); }
});

router.get('/profile', requireAuth, async (req, res) => {
  try {
    res.json(await getGuildProfile(req.user!.id));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/register/iron', requireGuildMember, async (req, res) => {
  try {
    res.json(await registerIron(req.user!.id));
  } catch (error) {
    fail(res, error);
  }
});

router.get('/kingdoms', requireAuth, async (_req, res) => { try { res.json(await getGuildKingdoms()); } catch (error) { fail(res, error); } });

router.post('/onboarding', requireGuildMember, async (req, res) => {
  try {
    const adventurerName = typeof req.body?.adventurerName === 'string' ? req.body.adventurerName : '';
    const kingdom = typeof req.body?.kingdom === 'string' ? req.body.kingdom : '';
    const path = req.body?.path === 'EXAM' ? 'EXAM' : 'IRON';
    res.status(201).json(await completeGuildOnboarding(req.user!.id, { adventurerName, kingdom, path }));
  } catch (error) { fail(res, error); }
});

router.post('/travel', requireGuildMember, async (req, res) => {
  try { const destination = typeof req.body?.kingdom === 'string' ? req.body.kingdom : ''; res.status(201).json(await travelToKingdom(req.user!.id, destination)); } catch (error) { fail(res, error); }
});

router.get('/kingdom/:kingdom', requireAuth, async (req, res) => {
  try { res.json(await getGuildKingdom(req.user!.id, req.params.kingdom)); } catch (error) { fail(res, error); }
});

router.get('/notifications', requireAuth, async (req, res) => {
  try {
    res.json(await guild.listNotifications(req.user!.id));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/notifications/read-all', requireAuth, async (req, res) => {
  try {
    await guild.markAllNotificationsRead(req.user!.id);
    res.json({ ok: true });
  } catch (error) { fail(res, error); }
});

router.post('/notifications/:id/read', requireAuth, async (req, res) => {
  try {
    res.json({ ok: await guild.markNotificationRead(req.user!.id, Number(req.params.id)) });
  } catch (error) {
    fail(res, error);
  }
});

router.get('/exam', requireAuth, async (req, res) => {
  try {
    const exam = await getPlacementExam(req.user!.id);
    if (exam?.status === 'IN_PROGRESS' && new Date(exam.expires_at).getTime() <= Date.now()) {
      await expireExam(req.user!.id);
      res.json(await getPlacementExam(req.user!.id));
      return;
    }
    res.json(exam);
  } catch (error) {
    fail(res, error);
  }
});

router.post('/exam/start', requireGuildMember, async (req, res) => {
  try {
    res.status(201).json(await startPlacementExam(req.user!.id));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/exam/import', requireGuildMember, async (req, res) => {
  try {
    const score = typeof req.body?.score === 'string' || typeof req.body?.score === 'number' ? String(req.body.score) : '';
    res.json(await importPlacementExamScore(req.user!.id, score));
  } catch (error) {
    fail(res, error);
  }
});

router.post('/exam/cashout', requireGuildMember, async (req, res) => {
  try {
    res.json(await cashOutExam(req.user!.id));
  } catch (error) {
    fail(res, error);
  }
});

router.get('/war', optionalAuth, async (req, res) => {
  try {
    const active = await getActiveWar();
    if (!active) { res.json(null); return; }
    if (req.user) void syncWarScoresForUser(active.id, req.user.id).catch(() => undefined);
    res.json(await getWarBoard(active.id, req.user?.id));
  } catch (error) { fail(res, error); }
});

router.post('/war/:cycleId/summons', requireGuildMember, async (req, res) => {
  try {
    res.status(201).json(await useWarSummons(req.params.cycleId, req.user!.id));
  } catch (error) { fail(res, error); }
});

router.get('/war/:cycleId/summons', requireAuth, async (req, res) => {
  try { res.json(await hasWarSummons(req.params.cycleId, req.user!.id)); }
  catch (error) { fail(res, error); }
});

router.post('/war/:cycleId/quests/:questId/import', requireGuildMember, async (req, res) => {
  try { res.json(await importWarQuestScore(req.params.cycleId, req.params.questId, req.user!.id, String(req.body?.score ?? ''))); }
  catch (error) { fail(res, error); }
});

router.post('/war/:cycleId/quests/:questId/load', requireGuildMember, async (req, res) => {
  try { res.json(await loadWarQuestScore(req.params.cycleId, req.params.questId, req.user!.id)); }
  catch (error) { fail(res, error); }
});

router.post('/war/:cycleId/trump', requireGuildMember, async (req, res) => {
  try {
    const active = await getActiveWar();
    if (!active || active.id !== req.params.cycleId || active.phase !== 'TRUMP') { res.status(409).json({ error: 'Trump card submission is closed.' }); return; }
    const beatmapId = Number(req.body?.beatmapId);
    const difficultyId = Number(req.body?.difficultyId);
    const beatmapsetId = req.body?.beatmapsetId == null ? null : Number(req.body.beatmapsetId);
    if (!Number.isInteger(beatmapId) || beatmapId <= 0 || !Number.isInteger(difficultyId) || difficultyId <= 0 ||
        (beatmapsetId !== null && (!Number.isInteger(beatmapsetId) || beatmapsetId <= 0))) {
      res.status(400).json({ error: 'A valid beatmap, difficulty, and optional beatmapset ID are required.' });
      return;
    }
    res.status(201).json(await submitTrumpCard(active.id, req.user!.id, {
      beatmapId, beatmapsetId,
      difficultyId, modRequirement: String(req.body?.modRequirement ?? 'FM'), notes: String(req.body?.notes ?? '').slice(0, 1000),
    }));
  } catch (error) { fail(res, error); }
});

router.post('/war/:cycleId/vip-maps', requireAuth, async (req, res) => {
  try {
    const osuId = Number(req.user!.osu_id);
    if (osuId !== WAR_PRIMARY_VIP_SUPPLIER_OSU_ID && !req.user!.is_admin) {
      res.status(403).json({ error: 'Only an authorized VIP map supplier may submit War VIP maps.' });
      return;
    }
    const active = await getActiveWar();
    if (!active || active.id !== req.params.cycleId) { res.status(404).json({ error: 'War cycle is not active.' }); return; }
    const difficultyId = Number(req.body?.difficultyId);
    const beatmapId = Number(req.body?.beatmapId);
    const beatmapsetId = req.body?.beatmapsetId == null ? null : Number(req.body.beatmapsetId);
    if (!Number.isInteger(difficultyId) || difficultyId <= 0 || !Number.isInteger(beatmapId) || beatmapId <= 0 ||
        (beatmapsetId !== null && (!Number.isInteger(beatmapsetId) || beatmapsetId <= 0))) {
      res.status(400).json({ error: 'A valid beatmap, difficulty, and optional beatmapset ID are required.' });
      return;
    }
    res.status(201).json(await submitVipWarMap(active.id, req.user!.id, {
      difficultyId,
      beatmapId,
      beatmapsetId,
      modRequirement: String(req.body?.modRequirement ?? 'FM'),
      challengeRequirement: req.body?.challengeRequirement && typeof req.body.challengeRequirement === 'object' ? req.body.challengeRequirement : {},
    }));
  } catch (error) { fail(res, error); }
});

export default router;
