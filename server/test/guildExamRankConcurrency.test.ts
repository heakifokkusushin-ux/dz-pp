import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  registerAsIron: vi.fn(),
  lockGuildProfile: vi.fn(),
  setGuildRank: vi.fn(),
  updateExam: vi.fn(),
}))

vi.mock("../src/db.js", () => ({ pool: { connect: mocks.connect } }))
vi.mock("../src/repos/guild.js", () => ({
  registerAsIron: mocks.registerAsIron,
  lockGuildProfile: mocks.lockGuildProfile,
  setGuildRank: mocks.setGuildRank,
  updateExam: mocks.updateExam,
}))

import { cashOutExam } from "../src/services/beatmapHunts.js"

describe("Guild exam rank concurrency boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() })
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id")) {
        return { rows: [{ id: "exam-1", status: "IN_PROGRESS", highest_cleared_test: 2 }] }
      }
      return { rows: [] }
    })
    mocks.registerAsIron.mockResolvedValue({ user_id: 7, guild_rank: "IRON" })
    mocks.lockGuildProfile.mockResolvedValue({ user_id: 7, guild_rank: "IRON" })
    mocks.setGuildRank.mockResolvedValue(undefined)
    mocks.updateExam.mockResolvedValue(undefined)
  })

  it("locks the user and Guild profile before assigning the exam rank", async () => {
    const order: string[] = []
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id")) {
        order.push("lock-exam")
        return { rows: [{ id: "exam-1", status: "IN_PROGRESS", highest_cleared_test: 2 }] }
      }
      if (sql.includes("SELECT id FROM users WHERE id = $1 FOR UPDATE")) order.push("lock-user")
      if (sql === "COMMIT") order.push("commit")
      if (sql.includes("INSERT INTO dzp_ledger")) return { rows: [{ id: "ledger-1" }] }
      return { rows: [] }
    })
    mocks.registerAsIron.mockImplementation(async () => order.push("register"))
    mocks.lockGuildProfile.mockImplementation(async () => {
      order.push("lock-profile")
      return { user_id: 7, guild_rank: "IRON" }
    })
    mocks.setGuildRank.mockImplementation(async () => order.push("set-rank"))

    await expect(cashOutExam(7)).resolves.toMatchObject({ rank: "GOLD", rewardDzp: 750 })
    expect(order).toEqual(["lock-exam", "lock-user", "register", "lock-profile", "set-rank", "commit"])
  })
})
