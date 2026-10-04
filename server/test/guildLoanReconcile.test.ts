import { describe, expect, it } from "vitest"

describe("Guild loan reconciliation stale-list boundary", () => {
  it("requires the locked loan to still be due and past its one-day repayment interval", () => {
    const now = Date.now()
    const dueSoon = {
      due_at: new Date(now + 60_000).toISOString(),
      last_repayment_at: null,
    }
    const recentlyPaid = {
      due_at: new Date(now - 60_000).toISOString(),
      last_repayment_at: new Date(now - 60 * 60 * 1000).toISOString(),
    }
    const eligible = {
      due_at: new Date(now - 60_000).toISOString(),
      last_repayment_at: new Date(now - 25 * 60 * 60 * 1000).toISOString(),
    }
    const shouldCollect = (loan: typeof dueSoon) =>
      new Date(loan.due_at).getTime() <= now &&
      (!loan.last_repayment_at ||
        new Date(loan.last_repayment_at).getTime() <= now - 24 * 60 * 60 * 1000)

    expect(shouldCollect(dueSoon)).toBe(false)
    expect(shouldCollect(recentlyPaid)).toBe(false)
    expect(shouldCollect(eligible)).toBe(true)
  })
})
