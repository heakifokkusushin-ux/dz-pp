import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  poolQuery: vi.fn(),
  updateExam: vi.fn(),
  register: vi.fn(),
  lockProfile: vi.fn(),
  setRank: vi.fn(),
  clearWarning: vi.fn(),
  ledger: vi.fn(),
  season: vi.fn(),
}))

vi.mock("../src/db.js", () => ({
  pool: { connect: mocks.connect, query: mocks.poolQuery },
}))
vi.mock("../src/repos/guild.js", () => ({
  updateExam: mocks.updateExam,
  registerAsIron: mocks.register,
  lockGuildProfile: mocks.lockProfile,
  setGuildRank: mocks.setRank,
  clearDemotionWarning: mocks.clearWarning,
  getExamForUser: vi.fn(),
}))
vi.mock("../src/repos/beatmapHunts.js", () => ({
  insertLedger: mocks.ledger,
  getCurrentSeason: mocks.season,
}))

import { cashOutExam, expireExam } from "../src/services/beatmapHunts.js"

describe("Guild Placement Exam lifecycle concurrency boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() })
    mocks.poolQuery.mockResolvedValue({ rows: [] })
    mocks.season.mockResolvedValue(1)
    mocks.register.mockResolvedValue({ user_id: 7, guild_rank: "IRON" })
    mocks.lockProfile.mockResolvedValue({ user_id: 7, guild_rank: "IRON" })
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id")) {
        return {
          rows: [{ id: "exam-1", status: "IN_PROGRESS", highest_cleared_test: 2 }],
        }
      }
      return { rows: [] }
    })
  })

  it("locks the exam before cash-out reward mutation", async () => {
    await expect(cashOutExam(7)).resolves.toMatchObject({ rewardDzp: 750 })
    const calls = mocks.query.mock.calls.map(([sql]) => String(sql))
    const lockIndex = calls.findIndex((sql) =>
      sql.includes("guild_placement_exams WHERE user_id = $1 FOR UPDATE"),
    )
    expect(lockIndex).toBeGreaterThanOrEqual(0)
    expect(mocks.ledger).toHaveBeenCalled()
    expect(mocks.updateExam).toHaveBeenCalled()
    expect(mocks.query).toHaveBeenCalledWith("COMMIT")
  })

  it("does not reward an exam that was already closed", async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id")) {
        return { rows: [{ id: "exam-1", status: "CASHED_OUT", highest_cleared_test: 2 }] }
      }
      return { rows: [] }
    })
    await expect(cashOutExam(7)).rejects.toThrow("no active exam")
    expect(mocks.ledger).not.toHaveBeenCalled()
    expect(mocks.query).toHaveBeenCalledWith("ROLLBACK")
  })

  it("locks expiry and becomes a no-op after another lifecycle action closes the exam", async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id")) {
        return { rows: [{ id: "exam-1", status: "CASHED_OUT", highest_cleared_test: 2 }] }
      }
      return { rows: [] }
    })
    await expect(expireExam(7)).resolves.toBeUndefined()
    expect(mocks.ledger).not.toHaveBeenCalled()
    expect(mocks.query).toHaveBeenCalledWith("COMMIT")
  })
})
