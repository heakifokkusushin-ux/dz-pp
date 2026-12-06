import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn() }));

vi.mock('../db.js', () => ({ pool: { query: mocks.query } }));
vi.mock('./dzpp.js', () => ({ RANKING_COUNTRY: 'DZ' }));

import { getPlayerByOsuId, getPlayerByUsername } from './players.js';

describe('public player identity lookup', () => {
  it('uses stable osu_id for the primary local profile lookup', async () => {
    mocks.query.mockResolvedValueOnce({ rows: [] });

    await getPlayerByOsuId(222);

    const [sql, params] = mocks.query.mock.calls[0];
    expect(String(sql)).toContain('WHERE u.osu_id = $1');
    expect(params).toEqual([222, 'DZ']);
  });

  it('allows username fallback only when that local name is unambiguous', async () => {
    mocks.query.mockReset();
    mocks.query.mockResolvedValueOnce({ rows: [] });

    await getPlayerByUsername('Collision');

    const [sql, params] = mocks.query.mock.calls[0];
    expect(String(sql)).toContain('lower(u.username) = lower($1)');
    expect(String(sql)).toContain('(SELECT COUNT(*) FROM users ux WHERE lower(ux.username) = lower($1)) = 1');
    expect(params).toEqual(['Collision', 'DZ']);
  });
});
