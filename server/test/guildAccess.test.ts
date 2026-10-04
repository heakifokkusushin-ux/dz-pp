import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
const auth = vi.hoisted(() => vi.fn());
vi.mock('../src/middleware/auth.js', () => ({ requireAuth: auth }));
import { requireGuildMember } from '../src/middleware/guildAccess.js';

describe('Algeria-only Guild participation', () => {
  beforeEach(() => { auth.mockReset(); auth.mockImplementation(async (_request, _response, next) => next()); });
  const response = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() });
  it('permits an authenticated Algerian account independently of voting privileges', async () => {
    const next = vi.fn(); const res = response();
    await requireGuildMember({ user: { country_code: 'dz ', is_admin: false } } as Request, res as unknown as Response, next);
    expect(next).toHaveBeenCalledOnce();
  });
  it('refuses non-Algerian participation even for an administrator', async () => {
    const next = vi.fn(); const res = response();
    await requireGuildMember({ user: { country_code: 'FR', is_admin: true } } as Request, res as unknown as Response, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
  it('does not advance when authentication fails', async () => {
    auth.mockImplementation(async () => {}); const next = vi.fn(); const res = response();
    await requireGuildMember({} as Request, res as unknown as Response, next);
    expect(next).not.toHaveBeenCalled();
  });
});
