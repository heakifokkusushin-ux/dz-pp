import express from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from './http.js';

const mocks = vi.hoisted(() => ({
  fetchPublicUser: vi.fn(),
  findByOsuId: vi.fn(),
  transferChallengeMap: vi.fn(),
  getPlayerByUsername: vi.fn(),
  getPlayerByOsuId: vi.fn(),
  findCurrent: vi.fn(),
  getLivePlayerDzpp: vi.fn(),
}));

vi.mock(import('../src/middleware/auth.js'), () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { id: 7, osu_id: '700', username: 'Sender' };
    next();
  },
}));

vi.mock(import('../src/middleware/rateLimit.js'), () => ({
  rateLimit: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock(import('../src/repos/challengeMapOwnership.js'), () => ({
  getChallengeMapCollection: vi.fn(),
  transferChallengeMap: mocks.transferChallengeMap,
}));

vi.mock(import('../src/repos/players.js'), () => ({
  getPlayerByUsername: mocks.getPlayerByUsername,
  getPlayerByOsuId: mocks.getPlayerByOsuId,
  getPlayerOwnedItems: vi.fn(),
  getProfileBannerUrl: vi.fn(),
  updateProfileBannerUrl: vi.fn(),
}));

vi.mock(import('../src/repos/dzpp.js'), () => ({ getLivePlayerDzpp: mocks.getLivePlayerDzpp }));
vi.mock(import('../src/repos/rounds.js'), () => ({ findCurrent: mocks.findCurrent }));
vi.mock(import('../src/services/osu.js'), () => ({ fetchPublicUser: mocks.fetchPublicUser }));
vi.mock(import('../src/repos/users.js'), () => ({ findByOsuId: mocks.findByOsuId }));

import playersRouter from '../src/routes/players.js';

function appForPlayers() {
  const app = express();
  app.use(express.json());
  app.use('/api/players', playersRouter);
  return app;
}

describe('challenge-map gift identity resolution', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findCurrent.mockResolvedValue(null);
    mocks.getLivePlayerDzpp.mockResolvedValue(0);
  });

  it('resolves the typed username through osu and transfers to the local account with that osu_id', async () => {
    // The typed name can collide with stale local usernames. osu! says the
    // canonical account is osu_id 222, whose local row currently has a different name.
    mocks.fetchPublicUser.mockResolvedValue({ id: 222, username: 'CurrentName' });
    mocks.findByOsuId.mockResolvedValue({ id: 42, osu_id: '222', username: 'CurrentName' });
    mocks.transferChallengeMap.mockResolvedValue(undefined);

    const response = await requestJson(appForPlayers(), 'POST', '/api/players/challenge-collection/gift', {
      roundId: 3,
      submissionId: 9,
      recipientUsername: 'SharedName',
    });

    expect(response.status).toBe(200);
    expect(mocks.fetchPublicUser).toHaveBeenCalledWith('SharedName');
    expect(mocks.findByOsuId).toHaveBeenCalledWith(222);
    expect(mocks.transferChallengeMap).toHaveBeenCalledWith(7, 3, 9, 42);
  });

  it('does not fall back to a stale local username when the resolved osu_id is not registered locally', async () => {
    mocks.fetchPublicUser.mockResolvedValue({ id: 333, username: 'NewOwner' });
    mocks.findByOsuId.mockResolvedValue(null);

    const response = await requestJson(appForPlayers(), 'POST', '/api/players/challenge-collection/gift', {
      roundId: 3,
      submissionId: 9,
      recipientUsername: 'OldLocalName',
    });

    expect(response.status).toBe(400);
    expect(response.json).toEqual({ error: 'Recipient player was not found.' });
    expect(mocks.transferChallengeMap).not.toHaveBeenCalled();
  });

  it('uses current osu identity for profile reads instead of a colliding stale local username', async () => {
    const profile = (userId: number, osuId: string, username: string) => ({
      user_id: userId,
      osu_id: osuId,
      username,
      country_code: 'DZ',
      avatar_url: null,
      profile_banner_url: null,
      global_rank: 100,
      dzpp: 0,
      dzpp_rank: null,
      rounds_played: 0,
      first_places: 0,
      best_placement: null,
      qualified_score_total: '0',
      challenge_plays: 0,
      total_challenge_score: '0',
      approved_beatmaps: 0,
      votes_received: 0,
      duel_pp: 0,
      duel_pp_rank: null,
      duel_history: [],
    });

    mocks.fetchPublicUser.mockResolvedValue({
      id: 222,
      username: 'SharedName',
      statistics: { global_rank: 90, country_rank: 5, pp: 1234 },
    });
    mocks.getPlayerByOsuId.mockResolvedValue(profile(42, '222', 'SharedName'));
    mocks.getPlayerByUsername.mockResolvedValue(profile(11, '111', 'SharedName'));

    const response = await requestJson(appForPlayers(), 'GET', '/api/players/SharedName');

    expect(response.status).toBe(200);
    expect(response.json.userId).toBe(42);
    expect(mocks.getPlayerByOsuId).toHaveBeenCalledWith(222);
  });

  it('falls back to the local profile read when osu is temporarily unavailable', async () => {
    mocks.fetchPublicUser.mockRejectedValue(new Error('osu! API unavailable'));
    mocks.getPlayerByUsername.mockResolvedValue({
      user_id: 42,
      osu_id: '222',
      username: 'KnownLocal',
      country_code: 'DZ',
      avatar_url: null,
      profile_banner_url: null,
      global_rank: 100,
      dzpp: 0,
      dzpp_rank: null,
      rounds_played: 0,
      first_places: 0,
      best_placement: null,
      qualified_score_total: '0',
      challenge_plays: 0,
      total_challenge_score: '0',
      approved_beatmaps: 0,
      votes_received: 0,
      duel_pp: 0,
      duel_pp_rank: null,
      duel_history: [],
    });

    const response = await requestJson(appForPlayers(), 'GET', '/api/players/KnownLocal');

    expect(response.status).toBe(200);
    expect(response.json.userId).toBe(42);
    expect(mocks.getPlayerByUsername).toHaveBeenCalledWith('KnownLocal');
  });

  it('does not revive a stale local username when osu says that username no longer exists', async () => {
    mocks.fetchPublicUser.mockRejectedValue(new Error('osu! GET /users/OldName/osu failed: 404'));
    mocks.getPlayerByUsername.mockResolvedValue({ user_id: 11, osu_id: '111', username: 'OldName' });

    const response = await requestJson(appForPlayers(), 'GET', '/api/players/OldName');

    expect(response.status).toBe(404);
    expect(response.json).toEqual({ error: 'Player not found' });
    expect(mocks.getPlayerByUsername).not.toHaveBeenCalled();
  });
});
