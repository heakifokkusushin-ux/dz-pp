import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn(), read: vi.fn(), connect: vi.fn(), release: vi.fn(), loan: vi.fn(), ledger: vi.fn(), repayment: vi.fn() }));
vi.mock('../src/db.js', () => ({ pool: { query: mocks.read, connect: mocks.connect } }));
vi.mock('../src/repos/beatmapHunts.js', () => ({ getCurrentSeason: vi.fn(async () => 1), insertLedger: mocks.ledger }));
vi.mock('../src/repos/guild.js', () => ({ getActiveLoan: mocks.loan, applyLoanRepayment: mocks.repayment }));
vi.mock('../src/services/beatmapHunts.js', () => ({ GuildRuleError: class extends Error {} }));
import { claimQuestReward, getKingdomLeaderboard, listQuestRewards } from '../src/services/guildQuestDesk.js';

describe('claim-once Guild quest rewards', () => {
  const huntId = '12345678-1234-1234-1234-123456789abc';
  let reward: { bounty_dzp: number; claimed_at: string | null } | null;
  beforeEach(() => {
    vi.resetAllMocks();
    reward = { bounty_dzp: 1000, claimed_at: null };
    mocks.connect.mockResolvedValue({ query: mocks.query, release: mocks.release });
    mocks.loan.mockResolvedValue(null);
    mocks.query.mockImplementation(async (sql: string) => ({ rows: sql.startsWith('SELECT * FROM guild_quest_rewards') && reward ? [reward] : [] }));
  });
  it('locks the owned reward and credits a bounty atomically without changing the archive', async () => {
    expect(await claimQuestReward(55, huntId)).toEqual({ bountyDzp: 1000, creditedDzp: 1000, repaymentDzp: 0 });
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining('user_id = $2 FOR UPDATE'), [huntId, 55]);
    expect(mocks.ledger).toHaveBeenCalledWith(expect.objectContaining({ amountDzp: 1000, referenceId: 'hunt-payout:' + huntId }), expect.anything());
    expect(mocks.query).toHaveBeenCalledWith('COMMIT');
    expect(mocks.query.mock.calls.some(([sql]) => sql.includes('UPDATE beatmap_hunts'))).toBe(false);
    expect(mocks.release).toHaveBeenCalled();
  });
  it('rejects already claimed rewards before any credit', async () => {
    reward!.claimed_at = new Date().toISOString();
    await expect(claimQuestReward(55, huntId)).rejects.toThrow('already been claimed');
    expect(mocks.ledger).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledWith('ROLLBACK');
  });
  it('rejects missing and other users’ rewards', async () => {
    reward = null;
    await expect(claimQuestReward(99, huntId)).rejects.toThrow('belongs to you');
    expect(mocks.ledger).not.toHaveBeenCalled();
  });
  it('rejects malformed contract IDs before opening a transaction', async () => {
    await expect(claimQuestReward(55, 'wrong')).rejects.toThrow('Invalid quest');
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it('credits gross and deducts a due installment exactly once, not twice', async () => {
    mocks.loan.mockResolvedValue({ id: 'loan', due_at: new Date(0), remaining_dzp: 600, installment_percent: 25 });
    expect(await claimQuestReward(55, huntId)).toEqual({ bountyDzp: 1000, creditedDzp: 750, repaymentDzp: 250 });
    const credits = mocks.ledger.mock.calls.map(([entry]) => entry.amountDzp);
    expect(credits).toEqual([1000, -250]);
    expect(mocks.repayment).toHaveBeenCalledWith('loan', 250, expect.anything());
  });
  it('does not repay a loan before it is due', async () => {
    mocks.loan.mockResolvedValue({ id: 'loan', due_at: new Date(Date.now() + 86400000), remaining_dzp: 600, installment_percent: 25 });
    expect((await claimQuestReward(55, huntId)).creditedDzp).toBe(1000);
    expect(mocks.repayment).not.toHaveBeenCalled();
  });
  it('does not repay again inside the one-day installment interval', async () => {
    mocks.loan.mockResolvedValue({ id: 'loan', due_at: new Date(0), last_repayment_at: new Date(Date.now() - 60 * 60 * 1000), remaining_dzp: 600, installment_percent: 25 });
    expect((await claimQuestReward(55, huntId)).creditedDzp).toBe(1000);
    expect(mocks.repayment).not.toHaveBeenCalled();
  });
  it('rolls back claim state if ledger insertion fails', async () => {
    mocks.ledger.mockRejectedValue(new Error('Ledger unavailable'));
    await expect(claimQuestReward(55, huntId)).rejects.toThrow('Ledger unavailable');
    expect(mocks.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mocks.query).not.toHaveBeenCalledWith('COMMIT');
  });
  it('normalizes leaderboard numbers and handles zero attempts', async () => {
    mocks.read.mockResolvedValue({ rows: [{ exp: '1200', dzpGained: '500', questsTakenDown: '2', questsAttempted: '4' }, { exp: '0', dzpGained: null, questsTakenDown: '0', questsAttempted: '0' }] });
    const rows = await getKingdomLeaderboard(55);
    expect(rows[0]).toMatchObject({ exp: 1200, dzpGained: 500, successRate: 50 });
    expect(rows[1].successRate).toBe(0);
    expect(mocks.read).toHaveBeenCalledWith(expect.stringContaining("UPPER(TRIM(u.country_code)) = 'DZ'"), [55]);
  });
  it('keeps historical payouts in the desk, excluding duplicated reward-table entries', async () => {
    mocks.read.mockResolvedValue({ rows: [{ bountyDzp: '750', creditedDzp: '750', claimedAt: new Date() }] });
    expect(await listQuestRewards(55)).toEqual([expect.objectContaining({ bountyDzp: 750, creditedDzp: 750 })]);
    expect(mocks.read).toHaveBeenCalledWith(expect.stringContaining('NOT EXISTS (SELECT 1 FROM guild_quest_rewards'), [55]);
  });
});
