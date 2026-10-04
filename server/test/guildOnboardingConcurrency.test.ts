import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  release: vi.fn(),
  lockProfile: vi.fn(),
  profile: vi.fn(),
  kingdom: vi.fn(),
  template: vi.fn(),
  complete: vi.fn(),
  createExam: vi.fn(),
  markExamUsed: vi.fn(),
  registerAsIron: vi.fn(),
}))

vi.mock("../src/db.js", () => ({
  pool: {
    connect: async () => ({ query: mocks.query, release: mocks.release }),
  },
}))
vi.mock("../src/repos/guild.js", () => ({
  lockGuildProfile: mocks.lockProfile,
  getGuildProfile: mocks.profile,
  getKingdom: mocks.kingdom,
  getExamTemplate: mocks.template,
  completeOnboarding: mocks.complete,
  createExam: mocks.createExam,
  markExamUsed: mocks.markExamUsed,
  registerAsIron: mocks.registerAsIron,
}))
vi.mock("../src/repos/beatmapHunts.js", () => ({}))
vi.mock("../src/services/guildProgression.js", () => ({ maybePromoteGuildPlayer: vi.fn() }))
vi.mock("../src/services/guildWar.js", () => ({ getActiveWar: vi.fn(), hasWarSummons: vi.fn() }))
vi.mock("../src/services/guildNotifications.js", () => ({ notify: vi.fn() }))
vi.mock("../src/services/osu.js", () => ({}))

import { completeGuildOnboarding } from "../src/services/beatmapHunts.js"

describe("Guild onboarding concurrency", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.lockProfile.mockResolvedValue({ user_id: 55, onboarding_completed: false, exam_used: false })
    mocks.profile.mockResolvedValue({ onboarding_completed: false, exam_used: false })
    mocks.kingdom.mockResolvedValue({ kingdom: "RE_ESTIZE" })
    mocks.template.mockResolvedValue({ test_number: 1 })
    mocks.complete.mockResolvedValue({ user_id: 55 })
    mocks.registerAsIron.mockResolvedValue({ user_id: 55, registration_status: "ACTIVE" })
    mocks.createExam.mockResolvedValue("exam-id")
    mocks.query.mockImplementation(async (sql: string) => {
      if (sql.includes("lower(adventurer_name)")) return { rows: [] }
      return { rows: [] }
    })
  })

  it("locks the Guild profile before onboarding preflight and exam creation", async () => {
    await completeGuildOnboarding(55, {
      adventurerName: "Heaki",
      kingdom: "RE_ESTIZE",
      path: "EXAM",
    })

    expect(mocks.lockProfile).toHaveBeenCalledWith(55, expect.anything())
    expect(mocks.complete).toHaveBeenCalledWith(
      55,
      { adventurerName: "Heaki", kingdom: "RE_ESTIZE" },
      expect.anything(),
    )
    expect(mocks.createExam).toHaveBeenCalledWith(55, expect.any(Date), expect.anything())
    expect(mocks.markExamUsed).toHaveBeenCalledWith(55, expect.anything())
  })
})
