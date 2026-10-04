import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ connect: vi.fn(), query: vi.fn(), release: vi.fn() }));
vi.mock('../src/db.js', () => ({ pool: { connect: mocks.connect, query: mocks.query } }));

import { createWarCycle } from '../src/services/guildWar.js';

describe('Kingdoms War cycle creation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.connect.mockResolvedValue({ query: mocks.query, release: mocks.release });
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT ends_at')) return { rows: [] };
      if (sql.includes('INSERT INTO guild_war_cycles')) return { rows: [{ id: 'war-1' }] };
      return { rows: [] };
    });
  });

  it('serializes the gap check and insert with a transaction-scoped advisory lock', async () => {
    await expect(createWarCycle(new Date('2030-01-01T00:00:00Z'))).resolves.toEqual({ id: 'war-1' });
    expect(mocks.query).toHaveBeenCalledWith('BEGIN');
    expect(mocks.query).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(1002)');
    expect(mocks.query.mock.invocationCallOrder.findIndex((n) => n === mocks.query.mock.invocationCallOrder.find((x, i) => typeof mocks.query.mock.calls[i]?.[0] === 'string' && mocks.query.mock.calls[i][0].includes('SELECT ends_at')))).toBeGreaterThan(-1);
    expect(mocks.query).toHaveBeenCalledWith('COMMIT');
    expect(mocks.release).toHaveBeenCalled();
  });

  it('rolls back when the spacing rule rejects the requested start', async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT ends_at')) return { rows: [{ ends_at: '2030-01-01T00:00:00Z' }] };
      return { rows: [] };
    });
    await expect(createWarCycle(new Date('2030-01-10T00:00:00Z'))).rejects.toThrow('60 days');
    expect(mocks.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mocks.query.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO guild_war_cycles'))).toBe(false);
    expect(mocks.release).toHaveBeenCalled();
  });
});
