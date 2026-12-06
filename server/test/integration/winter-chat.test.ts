import express from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from '../http.js';

const mocks = vi.hoisted(() => ({
  claims: null as { osuId: number; epoch: number } | null,
  user: null as { id: number; osu_id: string; session_epoch: number } | null,
  adminOsuIds: [] as number[],
  chat: { editionId: 7, status: 'live' as 'live' | 'completed' | null, messages: [] as unknown[] },
  postResult: null as unknown,
  getWinterChat: vi.fn(),
  postWinterChat: vi.fn(),
  deleteWinterChatMessage: vi.fn(),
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
    isCurrentAdmin: vi.fn((row: { osu_id: string }) => mocks.adminOsuIds.includes(Number(row.osu_id))),
  };
});

vi.mock('../../src/repos/winterChat.js', () => ({
  getWinterChat: mocks.getWinterChat,
  postWinterChat: mocks.postWinterChat,
  deleteWinterChatMessage: mocks.deleteWinterChatMessage,
}));

import winterRouter from '../../src/routes/winter.js';

function appForWinterChat() {
  const app = express();
  app.use(express.json());
  app.use('/winter', winterRouter);
  return app;
}

describe('Winter chat route isolation and permissions', () => {
  beforeEach(() => {
    mocks.claims = null;
    mocks.user = null;
    mocks.adminOsuIds = [];
    mocks.chat = { editionId: 7, status: 'live', messages: [] };
    mocks.postResult = { id: 1, editionId: 7, userId: 4, body: 'Hello Winter' };
    mocks.getWinterChat.mockReset().mockImplementation(async () => mocks.chat);
    mocks.postWinterChat.mockReset().mockImplementation(async () => mocks.postResult);
    mocks.deleteWinterChatMessage.mockReset().mockResolvedValue(true);
  });

  it('allows public reads without touching Monthly Competition chat', async () => {
    const response = await requestJson(appForWinterChat(), 'GET', '/winter/chat');
    expect(response.status).toBe(200);
    expect(response.json).toEqual(mocks.chat);
    expect(mocks.getWinterChat).toHaveBeenCalledOnce();
  });

  it('requires authentication to post', async () => {
    const response = await requestJson(appForWinterChat(), 'POST', '/winter/chat', { body: 'Hello' });
    expect(response.status).toBe(401);
    expect(mocks.postWinterChat).not.toHaveBeenCalled();
  });

  it('rejects empty or overlong messages before persistence', async () => {
    mocks.claims = { osuId: 100, epoch: 2 };
    mocks.user = { id: 4, osu_id: '100', session_epoch: 2 };
    const empty = await requestJson(appForWinterChat(), 'POST', '/winter/chat', { body: '  ' });
    const long = await requestJson(appForWinterChat(), 'POST', '/winter/chat', { body: 'x'.repeat(501) });
    expect(empty.status).toBe(400);
    expect(long.status).toBe(400);
    expect(mocks.postWinterChat).not.toHaveBeenCalled();
  });

  it('posts as the authenticated account', async () => {
    mocks.claims = { osuId: 100, epoch: 2 };
    mocks.user = { id: 4, osu_id: '100', session_epoch: 2 };
    const response = await requestJson(appForWinterChat(), 'POST', '/winter/chat', { body: '  Hello Winter  ' });
    expect(response.status).toBe(201);
    expect(mocks.postWinterChat).toHaveBeenCalledWith(4, 'Hello Winter');
  });

  it('restricts deletion to current administrators', async () => {
    mocks.claims = { osuId: 100, epoch: 2 };
    mocks.user = { id: 4, osu_id: '100', session_epoch: 2 };
    const denied = await requestJson(appForWinterChat(), 'DELETE', '/winter/chat/1');
    expect(denied.status).toBe(403);

    mocks.adminOsuIds = [100];
    const allowed = await requestJson(appForWinterChat(), 'DELETE', '/winter/chat/1');
    expect(allowed.status).toBe(200);
    expect(mocks.deleteWinterChatMessage).toHaveBeenCalledWith(1);
  });
});
