import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  poolQuery: vi.fn(),
}))

vi.mock("../src/db.js", () => ({
  pool: { connect: mocks.connect, query: mocks.poolQuery },
}))

import { adminOverrideHuntTier } from "../src/services/beatmapHunts.js"

describe("Guild Hunt tier override concurrency boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() })
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT id FROM beatmap_hunts WHERE id = $1 FOR UPDATE"))
        return { rows: [{ id: "hunt-1" }] }
      if (sql.includes("FROM beatmap_hunts"))
        return {
          rows: [
            {
              id: "hunt-1",
              bounty_dzp: 80,
              poster_user_id: 7,
              auto_tier: "BEGINNER",
              admin_tier: null,
            },
          ],
        }
      if (sql.includes("guild_hunt_tier_rules")) return { rows: [{ min_bounty_dzp: 100 }] }
      return { rows: [] }
    })
  })

  it("locks the Hunt before calculating the required top-up", async () => {
    await expect(
      adminOverrideHuntTier(99, "hunt-1", "ADVANCED", "admin review"),
    ).resolves.toEqual({ topUpDzp: 20, tier: "ADVANCED" })

    const calls = mocks.query.mock.calls.map(([sql]) => String(sql))
    const lockIndex = calls.findIndex((sql) =>
      sql.includes("SELECT id FROM beatmap_hunts WHERE id = $1 FOR UPDATE"),
    )
    const tierRuleIndex = calls.findIndex((sql) =>
      sql.includes("FROM guild_hunt_tier_rules"),
    )
    expect(lockIndex).toBeGreaterThanOrEqual(0)
    expect(tierRuleIndex).toBeGreaterThan(lockIndex)
    expect(mocks.query).toHaveBeenCalledWith("COMMIT")
  })
})
