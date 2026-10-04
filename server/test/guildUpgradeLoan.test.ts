import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  poolQuery: vi.fn(),
}))

vi.mock("../src/db.js", () => ({
  pool: { connect: mocks.connect, query: mocks.poolQuery },
}))

import { acceptUpgradeLoan } from "../src/services/beatmapHunts.js"

describe("Guild Hunt upgrade loan concurrency boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() })
    mocks.poolQuery.mockResolvedValue({ rows: [] })
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT id FROM beatmap_hunts WHERE id = $1 FOR UPDATE"))
        return { rows: [{ id: "hunt-1" }] }
      if (sql.includes("FROM beatmap_hunts h JOIN users"))
        return {
          rows: [{ id: "hunt-1", poster_user_id: 7, status: "PENDING_UPGRADE", upgrade_required_dzp: 100 }],
        }
      if (sql.includes("guild_loans WHERE user_id")) return { rows: [] }
      if (sql.includes("INSERT INTO guild_loans")) return { rows: [] }
      if (sql.includes("INSERT INTO dzp_ledger")) return { rows: [{ id: "ledger-1" }] }
      return { rows: [] }
    })
  })

  it("locks the Hunt before reading upgrade state", async () => {
    const result = await acceptUpgradeLoan(7, "hunt-1")
    expect(result.amountDzp).toBe(100)

    const calls = mocks.query.mock.calls.map(([sql]) => String(sql))
    const lockIndex = calls.findIndex((sql) =>
      sql.includes("SELECT id FROM beatmap_hunts WHERE id = $1 FOR UPDATE"),
    )
    const huntReadIndex = calls.findIndex((sql) =>
      sql.includes("FROM beatmap_hunts h JOIN users"),
    )
    expect(lockIndex).toBeGreaterThanOrEqual(0)
    expect(huntReadIndex).toBeGreaterThan(lockIndex)
    expect(mocks.query).toHaveBeenCalledWith("COMMIT")
  })
})
