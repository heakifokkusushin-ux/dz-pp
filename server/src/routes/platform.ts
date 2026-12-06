import { Router } from 'express';
import { getLevelRush, getMappingStats, getPlayerProgress, getPlayerStreak, listActivity, getLatestRoundRecap } from '../repos/platform.js';

const router = Router();

router.get('/activity', async (req, res) => {
  try {
    const rows = await listActivity(Number(req.query.limit) || 30);
    res.json(rows.map((r) => ({ id: r.id, userId: r.user_id, username: r.username, avatarUrl: r.avatar_url, roundId: r.round_id, roundNumber: r.round_number, type: r.type, payload: r.payload, createdAt: r.created_at.toISOString() })));
  } catch { res.status(503).json({ error: 'Activity feed unavailable' }); }
});

router.get('/level-rush', async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 10;
    res.json(await getLevelRush(limit));
  } catch { res.status(503).json({ error: 'Level rush leaderboard unavailable' }); }
});

router.get('/players/:userId/progression', async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(400).json({ error: 'Invalid user id' });
  try { res.json({ progression: await getPlayerProgress(userId), streak: await getPlayerStreak(userId), mapping: await getMappingStats(userId) }); }
  catch { res.status(503).json({ error: 'Player progression unavailable' }); }
});

router.get('/mapping-stats', async (_req, res) => {
  try { res.json(await getMappingStats()); } catch { res.status(503).json({ error: 'Mapping statistics unavailable' }); }
});

router.get('/recap', async (_req, res) => {
  try {
    const { round, nextStart } = await getLatestRoundRecap();
    if (!round) return res.json(null);
    const archiveAt = nextStart ? new Date(nextStart.getTime() + 24 * 60 * 60 * 1000) : null;
    if (archiveAt && Date.now() >= archiveAt.getTime()) return res.json(null);
    res.json({ roundNumber: round.round_number, month: round.month, year: round.year, winner: round.title ? { title: round.title, artist: round.artist, difficultyName: round.difficulty_name, coverUrl: round.cover_url } : null, winnerVoteCount: round.winner_vote_count, totalVotes: round.total_votes, archiveAt: archiveAt?.toISOString() ?? null });
  } catch { res.status(503).json({ error: 'Round recap unavailable' }); }
});

export default router;
