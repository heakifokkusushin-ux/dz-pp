import { describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  poolConnect: vi.fn(),
  lockGuildProfile: vi.fn(),
  getExamForUser: vi.fn(),
  getExamTemplate: vi.fn(),
  createExam: vi.fn(),
  markExamUsed: vi.fn(),
  registerAsIron: vi.fn(),
}))

vi.mock("../src/db.js", () => ({ pool: { connect: mocks.poolConnect } }))
vi.mock("../src/repos/guild.js", () => ({
  lockGuildProfile: mocks.lockGuildProfile,
  getExamForUser: mocks.getExamForUser,
  getExamTemplate: mocks.getExamTemplate,
  createExam: mocks.createExam,
  markExamUsed: mocks.markExamUsed,
  registerAsIron: mocks.registerAsIron,
}))

import { registerIron, startPlacementExam } from "../src/services/beatmapHunts.js"

function client() {
  return { query: vi.fn().mockResolvedValue({ rows: [] }), release: vi.fn() }
}

describe("Guild placement start concurrency", () => {
  it("locks the profile before Placement Exam eligibility checks", async () => {
    const db = client()
    mocks.poolConnect.mockResolvedValue(db)
    mocks.lockGuildProfile.mockResolvedValue({ registration_status: "UNREGISTERED", exam_used: false })
    mocks.getExamForUser.mockResolvedValue(null)
    mocks.getExamTemplate.mockResolvedValue({ test_number: 1 })
    mocks.createExam.mockResolvedValue("exam-id")

    await startPlacementExam(55)

    expect(mocks.lockGuildProfile).toHaveBeenCalledWith(55, db)
    expect(mocks.getExamForUser).toHaveBeenCalledWith(55, db)
    expect(mocks.createExam).toHaveBeenCalled()
  })

  it("locks the profile before Iron registration", async () => {
    const db = client()
    mocks.poolConnect.mockResolvedValue(db)
    mocks.lockGuildProfile.mockResolvedValue({ registration_status: "UNREGISTERED" })
    mocks.registerAsIron.mockResolvedValue({ registration_status: "ACTIVE", guild_rank: "IRON" })

    await registerIron(55)

    expect(db.query).toHaveBeenCalledWith(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [55],
    )
    expect(mocks.lockGuildProfile).toHaveBeenCalledWith(55, db)
    expect(mocks.registerAsIron).toHaveBeenCalledWith(55, db)
  })
})
