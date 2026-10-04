import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  registerAsIron: vi.fn(),
  lockGuildProfile: vi.fn(),
  setGuildRank: vi.fn(),
  clearDemotionWarning: vi.fn(),
  createNotification: vi.fn(),
}))

vi.mock("../src/db.js", () => ({ pool: { connect: mocks.connect } }))
vi.mock("../src/repos/guild.js", () => ({
  registerAsIron: mocks.registerAsIron,
  lockGuildProfile: mocks.lockGuildProfile,
  setGuildRank: mocks.setGuildRank,
  clearDemotionWarning: mocks.clearDemotionWarning,
  createNotification: mocks.createNotification,
}))

import { adminSetPlayerRank } from "../src/services/beatmapHunts.js"

describe("Guild admin rank concurrency boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() })
    mocks.query.mockResolvedValue({ rows: [] })
    mocks.registerAsIron.mockResolvedValue({ user_id: 7, guild_rank: "IRON" })
    mocks.lockGuildProfile.mockResolvedValue({ user_id: 7, guild_rank: "IRON" })
    mocks.setGuildRank.mockResolvedValue(undefined)
    mocks.clearDemotionWarning.mockResolvedValue(undefined)
    mocks.createNotification.mockResolvedValue(undefined)
  })

  it("locks the Guild profile before mutating the administrative rank", async () => {
    const order: string[] = []
    mocks.registerAsIron.mockImplementation(async () => order.push("register"))
    mocks.lockGuildProfile.mockImplementation(async () => {
      order.push("lock-profile")
      return { user_id: 7, guild_rank: "IRON" }
    })
    mocks.setGuildRank.mockImplementation(async () => order.push("set-rank"))

    await expect(adminSetPlayerRank(99, 7, "SILVER", "admin adjustment")).resolves.toBeUndefined()

    expect(order).toEqual(["register", "lock-profile", "set-rank"])
    expect(mocks.query).toHaveBeenCalledWith("COMMIT")
  })
})
