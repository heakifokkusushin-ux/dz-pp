import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  query: vi.fn(),
  read: vi.fn(),
  fetchScore: vi.fn(),
  examTemplate: vi.fn(),
  updateExam: vi.fn(),
}))

vi.mock("../src/db.js", () => ({
  pool: { connect: mocks.connect, query: mocks.read },
}))
vi.mock("../src/services/osu.js", () => ({
  fetchScoreById: mocks.fetchScore,
  fetchBeatmapAnyStatus: vi.fn(),
  fetchUserScoresForDifficulty: vi.fn(),
  ScoreNotFound: class extends Error {},
}))
vi.mock("../src/repos/guild.js", () => ({
  getExamTemplate: mocks.examTemplate,
  updateExam: mocks.updateExam,
  registerAsIron: vi.fn(),
  setGuildRank: vi.fn(),
  clearDemotionWarning: vi.fn(),
}))

import { importPlacementExamScore } from "../src/services/beatmapHunts.js"

describe("Guild Placement Exam score import concurrency boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.connect.mockResolvedValue({ query: mocks.query, release: vi.fn() })
    mocks.read.mockImplementation(async () => ({ rows: [{ osu_id: 7 }] }))
    mocks.fetchScore.mockResolvedValue({
      osuScoreId: 123,
      userId: 7,
      beatmapId: 99,
      score: 980000,
      accuracy: 99,
      maxCombo: 1000,
    misses: 0,
    mods: "",
    pp: 200,
    passed: true,
    ruleset: "osu",
    endedAt: new Date().toISOString(),
    rank: "A",
  })
    mocks.examTemplate.mockResolvedValue({
      difficulty_id: 99,
      requirements: { minAccuracy: 98 },
    })
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id")) {
        return {
          rows: [{
            id: "exam-1",
            status: "IN_PROGRESS",
            current_test_number: 2,
            highest_cleared_test: 1,
            expires_at: new Date(Date.now() + 86400000),
          }],
        }
      }
      if (sql.includes("INSERT INTO guild_placement_exam_attempts"))
        return { rows: [{ id: "attempt-1" }] }
      return { rows: [] }
    })
  })

  it("locks and re-reads the exam before recording the imported score", async () => {
    await expect(importPlacementExamScore(55, "123")).resolves.toMatchObject({
      passed: true,
      currentTestNumber: 3,
    })
    const calls = mocks.query.mock.calls.map(([sql]) => String(sql))
    const lockIndex = calls.findIndex((sql) =>
      sql.includes("guild_placement_exams WHERE user_id = $1 FOR UPDATE"),
    )
    const insertIndex = calls.findIndex((sql) =>
      sql.includes("INSERT INTO guild_placement_exam_attempts"),
    )
    expect(lockIndex).toBeGreaterThanOrEqual(0)
    expect(insertIndex).toBeGreaterThan(lockIndex)
    expect(mocks.examTemplate).toHaveBeenCalledWith(2, expect.anything())
  })

  it("does not record a score when the exam closed while osu! data was fetched", async () => {
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("guild_placement_exams WHERE user_id"))
        return { rows: [{ id: "exam-1", status: "CASHED_OUT", current_test_number: 2, highest_cleared_test: 1 }] }
      return { rows: [] }
    })
    await expect(importPlacementExamScore(55, "123")).rejects.toThrow("already closed")
    expect(mocks.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO guild_placement_exam_attempts"))).toBe(false)
  })
})
