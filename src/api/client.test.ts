import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './client';

describe('API read error semantics', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('distinguishes an empty current round from an API failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(null), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const result = await api.rounds.current();

    expect(result).toEqual({ ok: true, data: null });
  });

  it('marks a network failure separately from an HTTP failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    const result = await api.rounds.current();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.kind).toBe('network');
      expect(result.status).toBe(0);
    }
  });

  it('preserves the server error and classifies HTTP failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'No active round' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const result = await api.rounds.current();

    expect(result).toEqual({
      ok: false,
      kind: 'http',
      status: 503,
      error: 'No active round',
    });
  });
});

describe('Guild API integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sends the permanent identity, kingdom and chosen path to onboarding', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal('fetch', fetchMock);
    await api.guild.onboarding('Moonwarden', 'SORCERER_KINGDOM', 'IRON');
    expect(fetchMock).toHaveBeenCalledWith('/api/guild/onboarding', expect.objectContaining({
      method: 'POST', credentials: 'include',
      body: JSON.stringify({ adventurerName: 'Moonwarden', kingdom: 'SORCERER_KINGDOM', path: 'IRON' }),
    }));
  });

  it('preserves server migration rejections without reporting success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Migration cooldown is active.' }), { status: 400 })));
    const result = await api.guild.travel('BAHARUTH');
    expect(result).toEqual({ ok: false, kind: 'http', status: 400, error: 'Migration cooldown is active.' });
  });

  it('loads the sealed archive using a read-only request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([])));
    vi.stubGlobal('fetch', fetchMock);
    const result = await api.beatmapHunts.claimed('ELITE');
    expect(result).toEqual({ ok: true, data: [] });
    expect(fetchMock).toHaveBeenCalledWith('/api/beatmap-hunts/claimed?tier=ELITE', { credentials: 'include' });
  });
});
