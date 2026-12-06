import express from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from '../http.js';

const mocks = vi.hoisted(() => ({
  claims: null as { osuId: number; epoch: number } | null,
  user: null as { id: number; osu_id: string; session_epoch: number } | null,
  getWinterAvailableScores: vi.fn(),
  importWinterScore: vi.fn(),
}));

vi.mock(import('../../src/session.js'), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, readSessionClaims: vi.fn(() => mocks.claims) };
});

vi.mock(import('../../src/repos/users.js'), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    findByOsuId: vi.fn(async () => mocks.user),
    isCurrentAdmin: vi.fn(() => false),
  };
});

vi.mock('../../src/services/winter.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getWinterAvailableScores: mocks.getWinterAvailableScores,
    importWinterScore: mocks.importWinterScore,
  };
});

import winterRouter from '../../src/routes/winter.js';

function appForWinterScores() {
  const app = express();
  app.use(express.json());
  app.use('/winter', winterRouter);
  return app;
}

describe('Winter player score import routes', () => {
  beforeEach(() => {
    mocks.claims = null;
    mocks.user = null;
    mocks.getWinterAvailableScores.mockReset().mockResolvedValue([]);
    mocks.importWinterScore.mockReset().mockResolvedValue({ ok: true, osuScoreId: 123456, qualified: true });
  });

  it('requires login before retrieving available scores', async () => {
    const response = await requestJson(appForWinterScores(), 'GET', '/winter/days/4/scores/available');
    expect(response.status).toBe(401);
    expect(mocks.getWinterAvailableScores).not.toHaveBeenCalled();
  });

  it('retrieves available scores for the authenticated player and selected day', async () => {
    mocks.claims = { osuId: 18844163, epoch: 1 };
    mocks.user = { id: 9, osu_id: '18844163', session_epoch: 1 };
    mocks.getWinterAvailableScores.mockResolvedValue([{ osuScoreId: 123456, score: 900000 }]);
    const response = await requestJson(appForWinterScores(), 'GET', '/winter/days/4/scores/available');
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ scores: [{ osuScoreId: 123456, score: 900000 }] });
    expect(mocks.getWinterAvailableScores).toHaveBeenCalledWith('4', { id: 9, osu_id: '18844163' });
  });

  it('rejects malformed score IDs before importing', async () => {
    mocks.claims = { osuId: 18844163, epoch: 1 };
    mocks.user = { id: 9, osu_id: '18844163', session_epoch: 1 };
    const response = await requestJson(appForWinterScores(), 'POST', '/winter/days/4/scores', { osuScoreId: 'not-a-number' });
    expect(response.status).toBe(400);
    expect(mocks.importWinterScore).not.toHaveBeenCalled();
  });

  it('submits a score ID for the authenticated player and selected day', async () => {
    mocks.claims = { osuId: 18844163, epoch: 1 };
    mocks.user = { id: 9, osu_id: '18844163', session_epoch: 1 };
    const response = await requestJson(appForWinterScores(), 'POST', '/winter/days/4/scores', { osuScoreId: 123456 });
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ ok: true, osuScoreId: 123456, qualified: true });
    expect(mocks.importWinterScore).toHaveBeenCalledWith('4', { id: 9, osu_id: '18844163' }, 123456);
  });
});
