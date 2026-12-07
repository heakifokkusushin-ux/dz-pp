import { Router } from 'express';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth.js';
import { parsePositiveInt, parsePositiveSafeInt } from '../lib/validation.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { pool } from '../db.js';
import { getWinterChat, postWinterChat, deleteWinterChatMessage } from '../repos/winterChat.js';
import { validateWinterChatBody } from '../domain/winterChat.js';
import { splitWinterMods, validateWinterModRequirement, validateWinterRequirements, winterAlgiersInstant } from '../domain/winter.js';
import {
  activateWinterEdition, createWinterEdition, getWinterAdminData, getWinterDashboard, updateWinterEdition,
  getWinterRankings, getWinterUpdates,
  getWinterDiscordConfig, publishWinterDayManually, resolveWinterWinner, saveWinterDiscordConfig,
  resolveWinterStandingTie, sendWinterAdminAnnouncement, sendWinterPreview, sendWinterTestMessage, updateWinterDay,
  getWinterAvailableScores, importWinterScore, WinterScoreError,
} from '../services/winter.js';

const router = Router();
const syncLimit = rateLimit({ limit: 5, windowMs: 60_000, what: 'Winter leaderboard refreshes' });
const winterChatLimit = rateLimit({ limit: 10, windowMs: 60_000, what: 'Winter chat messages' });
const winterScoreLimit = rateLimit({ limit: 10, windowMs: 60_000, what: 'Winter score imports' });

router.get('/days/:dayId/scores/available', requireAuth, winterScoreLimit, async (req, res) => {
  const dayId = parsePositiveInt(req.params.dayId);
  if (!dayId) { res.status(400).json({ error: 'Invalid Winter day id.' }); return; }
  try {
    const scores = await getWinterAvailableScores(String(dayId), { id: req.user!.id, osu_id: req.user!.osu_id });
    res.json({ scores });
  } catch (error) {
    if (error instanceof WinterScoreError) { res.status(error.status).json({ error: error.message }); return; }
    console.error('[winter] available scores failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not retrieve your osu! scores.' });
  }
});

router.post('/days/:dayId/scores', requireAuth, winterScoreLimit, async (req, res) => {
  const dayId = parsePositiveInt(req.params.dayId);
  const osuScoreId = parsePositiveSafeInt(req.body?.osuScoreId);
  if (!dayId || !osuScoreId) { res.status(400).json({ error: 'A valid Winter day and osu! score ID are required.' }); return; }
  try {
    const result = await importWinterScore(String(dayId), { id: req.user!.id, osu_id: req.user!.osu_id }, osuScoreId);
    res.json(result);
  } catch (error) {
    if (error instanceof WinterScoreError) { res.status(error.status).json({ error: error.message }); return; }
    console.error('[winter] score import failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not import that osu! score.' });
  }
});

router.get('/chat', async (_req, res) => {
  try { res.json(await getWinterChat()); }
  catch (error) {
    console.error('[winter-chat] read failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Winter chat is temporarily unavailable.' });
  }
});

router.post('/chat', requireAuth, winterChatLimit, async (req, res) => {
  const body = validateWinterChatBody(req.body?.body);
  if (!body) {
    res.status(400).json({ error: 'Write a message of 1–500 characters.' });
    return;
  }
  try {
    const message = await postWinterChat(req.user!.id, body);
    if (!message) { res.status(409).json({ error: 'Winter chat is read-only because no edition is currently live.' }); return; }
    res.status(201).json({ ok: true, message });
  } catch (error) {
    console.error('[winter-chat] post failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not save your Winter chat message.' });
  }
});

router.delete('/chat/:messageId', requireAdmin, async (req, res) => {
  const id = parsePositiveInt(req.params.messageId);
  if (!id) { res.status(400).json({ error: 'Message id must be a positive integer.' }); return; }
  try {
    const removed = await deleteWinterChatMessage(id);
    if (!removed) { res.status(404).json({ error: 'Winter chat message not found.' }); return; }
    res.json({ ok: true });
  } catch (error) {
    console.error('[winter-chat] delete failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not delete the Winter chat message.' });
  }
});

router.get('/', optionalAuth, syncLimit, async (req, res) => {
  try {
    res.json(await getWinterDashboard(req.user ? { id: req.user.id, osu_id: req.user.osu_id } : null));
  } catch (error) {
    console.error('[winter] dashboard read failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Winter data is temporarily unavailable.' });
  }
});

// Lightweight refresh for already-open Winter pages. It updates release state
// without repeatedly synchronizing the current player's osu! scores.
router.get('/status', async (_req, res) => {
  try { res.json(await getWinterDashboard(null)); }
  catch (error) {
    console.error('[winter] status refresh failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Winter status is temporarily unavailable.' });
  }
});

router.get('/updates', async (_req, res) => {
  try { res.json({ updates: await getWinterUpdates() }); }
  catch { res.status(503).json({ error: 'Winter updates are unavailable.' }); }
});

router.get('/rankings', async (_req, res) => {
  try { res.json(await getWinterRankings()); }
  catch { res.status(503).json({ error: 'Winter rankings are unavailable.' }); }
});

router.get('/admin', requireAdmin, async (_req, res) => {
  try { res.json(await getWinterAdminData()); }
  catch (error) {
    console.error('[winter] admin read failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Winter administration data is unavailable.' });
  }
});

router.post('/admin/editions', requireAdmin, async (req, res) => {
  const { name, startDate, publishTime } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 80 ||
      typeof startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !winterAlgiersInstant(startDate, typeof publishTime === 'string' ? publishTime : '')) {
    res.status(400).json({ error: 'Provide an edition name, start date, and Algeria publish time (HH:MM).' });
    return;
  }
  try {
    const id = await createWinterEdition({ name: name.trim(), startDate, publishTime, createdBy: req.user!.id });
    res.status(201).json({ ok: true, id });
  } catch (error) {
    console.error('[winter] edition creation failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not create the Winter edition.' });
  }
});

router.post('/admin/editions/:editionId/activate', requireAdmin, async (req, res) => {
  const id = parsePositiveInt(req.params.editionId);
  if (!id) { res.status(400).json({ error: 'Invalid edition id.' }); return; }
  try {
    const result = await activateWinterEdition(String(id));
    if (!result.ok) { res.status(409).json({ error: result.error }); return; }
    res.json({ ok: true });
  } catch (error) {
    console.error('[winter] activation failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not activate the Winter edition.' });
  }
});

router.patch('/admin/editions/:editionId', requireAdmin, async (req, res) => {
  const id = parsePositiveInt(req.params.editionId);
  const { name, startDate, publishTime } = req.body ?? {};
  if (!id || typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 80 ||
      typeof startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !winterAlgiersInstant(startDate, typeof publishTime === 'string' ? publishTime : '')) {
    res.status(400).json({ error: 'Provide a valid edition name, start date, and Algeria publish time.' }); return;
  }
  try {
    const updated = await updateWinterEdition(String(id), { name: name.trim(), startDate, publishTime });
    if (!updated) { res.status(409).json({ error: 'Only a non-completed edition can be edited; the start date cannot change after the first publication.' }); return; }
    res.json({ ok: true });
  } catch (error) {
    console.error('[winter] edition update failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not update the Winter edition.' });
  }
});

router.patch('/admin/days/:dayId', requireAdmin, async (req, res) => {
  const dayId = parsePositiveInt(req.params.dayId);
  const body = req.body ?? {};
  const beatmapId = parsePositiveInt(body.beatmapId);
  const requirements = validateWinterRequirements(body.requirements);
  const modRequirement = typeof body.modRequirement === 'string'
    ? validateWinterModRequirement(body.modRequirement || 'NM')
    : null;
  const scheduledAt = typeof body.scheduledAt === 'string' ? new Date(body.scheduledAt) : null;
  if (!dayId || !beatmapId || !requirements ||
      (body.publishMode !== 'automatic' && body.publishMode !== 'manual') ||
      !scheduledAt || Number.isNaN(scheduledAt.getTime()) ||
      typeof body.scheduleOverridden !== 'boolean' ||
      !modRequirement ||
      (modRequirement === 'NM' && (requirements.requiredMods?.length ?? 0) > 0) ||
      splitWinterMods(modRequirement).some((mod) => requirements.forbiddenMods?.includes(mod))) {
    res.status(400).json({ error: 'Invalid daily beatmap, requirements, publishing mode, or schedule.' });
    return;
  }
  try {
    const updated = await updateWinterDay(String(dayId), {
      beatmapId, modRequirement,
      requirements, publishMode: body.publishMode, scheduledAt,
      scheduleOverridden: body.scheduleOverridden,
    });
    if (!updated) { res.status(409).json({ error: 'Published daily challenges cannot be edited.' }); return; }
    res.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not validate the beatmap.';
    res.status(message.includes('Standard') ? 422 : 503).json({ error: message });
  }
});

router.post('/admin/days/:dayId/publish', requireAdmin, async (req, res) => {
  const dayId = parsePositiveInt(req.params.dayId);
  if (!dayId) { res.status(400).json({ error: 'Invalid day id.' }); return; }
  try {
    const day = await publishWinterDayManually(String(dayId));
    if (!day) { res.status(409).json({ error: 'Configure the beatmap and publish all earlier days before releasing this day.' }); return; }
    res.json({ ok: true, publishedAt: day.published_at?.toISOString() ?? null });
  } catch (error) {
    console.error('[winter] manual publish failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not publish this daily challenge.' });
  }
});

router.post('/admin/days/:dayId/winner', requireAdmin, async (req, res) => {
  const dayId = parsePositiveInt(req.params.dayId);
  const userId = parsePositiveInt(req.body?.userId);
  if (!dayId || !userId) { res.status(400).json({ error: 'A valid day and player are required.' }); return; }
  try {
    const ok = await resolveWinterWinner(String(dayId), userId, req.user!.id);
    if (!ok) { res.status(409).json({ error: 'Choose one of the tied top eligible players for this locked day.' }); return; }
    res.json({ ok: true });
  } catch (error) {
    console.error('[winter] winner resolution failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not resolve the daily winner.' });
  }
});

router.post('/admin/editions/:editionId/standings/resolve', requireAdmin, async (req, res) => {
  const editionId = parsePositiveInt(req.params.editionId);
  const userIds = req.body?.orderedUserIds;
  if (!editionId || !Array.isArray(userIds) || userIds.length < 2 || userIds.length > 100 || userIds.some((id: unknown) => !Number.isSafeInteger(id) || Number(id) <= 0)) {
    res.status(400).json({ error: 'Provide the complete ordered list of players in one tied standings group.' }); return;
  }
  try {
    const ok = await resolveWinterStandingTie(String(editionId), userIds as number[], req.user!.id);
    if (!ok) { res.status(409).json({ error: 'The edition must be completed and the selected players must form one complete tied group.' }); return; }
    res.json({ ok: true });
  } catch (error) {
    console.error('[winter] overall standings resolution failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not resolve this overall standings tie.' });
  }
});

router.get('/admin/discord', requireAdmin, async (_req, res) => {
  try { res.json(await getWinterDiscordConfig()); }
  catch { res.status(503).json({ error: 'Could not read Discord settings.' }); }
});

router.put('/admin/discord', requireAdmin, async (req, res) => {
  const body = req.body ?? {};
  const webhookUrl = typeof body.webhookUrl === 'string' && body.webhookUrl.trim() ? body.webhookUrl.trim() : null;
  if (webhookUrl && (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(webhookUrl) || webhookUrl.length > 2048)) {
    res.status(400).json({ error: 'Enter a valid HTTPS Discord webhook URL.' }); return;
  }
  if (typeof body.dailyReleaseEnabled !== 'boolean' || typeof body.provisionalStandingsEnabled !== 'boolean' || typeof body.firstPlaceChangesEnabled !== 'boolean' || (body.clearWebhook !== undefined && typeof body.clearWebhook !== 'boolean')) {
    res.status(400).json({ error: 'All three Discord notification switches are required.' }); return;
  }
  try {
    await saveWinterDiscordConfig({ webhookUrl, clearWebhook: body.clearWebhook === true, dailyReleaseEnabled: body.dailyReleaseEnabled, provisionalStandingsEnabled: body.provisionalStandingsEnabled, firstPlaceChangesEnabled: body.firstPlaceChangesEnabled });
    res.json({ ok: true, configured: Boolean(webhookUrl) });
  } catch (error) {
    console.error('[winter] Discord settings save failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Could not save Discord settings.' });
  }
});

router.post('/admin/discord/test', requireAdmin, async (_req, res) => {
  try {
    const sent = await sendWinterTestMessage();
    if (sent === 'missing') { res.status(409).json({ error: 'Configure a Discord webhook URL first.' }); return; }
    if (sent === 'failed') { res.status(502).json({ error: 'Discord rejected the test message. Check the saved webhook URL.' }); return; }
    res.json({ ok: true });
  }
  catch { res.status(503).json({ error: 'Discord test message could not be sent.' }); }
});

router.get('/admin/preview', requireAdmin, async (req, res) => {
  const kind = req.query.kind;
  const dayId = req.query.dayId === undefined ? null : parsePositiveInt(req.query.dayId);
  if (!['daily', 'standings', 'leader'].includes(String(kind)) || (req.query.dayId !== undefined && !dayId)) {
    res.status(400).json({ error: 'Choose a valid preview type and day.' }); return;
  }
  try {
    const content = await sendWinterPreview(dayId === null ? null : String(dayId), kind as 'daily' | 'standings' | 'leader');
    if (!content) { res.status(404).json({ error: 'No matching Winter day was found.' }); return; }
    res.json({ content });
  } catch { res.status(503).json({ error: 'Could not prepare the preview.' }); }
});

router.post('/admin/editions/:editionId/announcement', requireAdmin, async (req, res) => {
  const editionId = parsePositiveInt(req.params.editionId);
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!editionId || content.length < 3 || content.length > 1800) {
    res.status(400).json({ error: 'Announcement must contain 3–1800 characters.' }); return;
  }
  try {
    const { rows } = await pool.query('SELECT id FROM winter_editions WHERE id=$1', [editionId]);
    if (!rows[0]) { res.status(404).json({ error: 'Edition not found.' }); return; }
    await sendWinterAdminAnnouncement(String(editionId), content);
    res.json({ ok: true });
  } catch { res.status(503).json({ error: 'Could not publish the announcement.' }); }
});

export default router;
