import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  read: vi.fn(),
  release: vi.fn(),
  find: vi.fn(),
  reinforce: vi.fn(),
  recipients: vi.fn(),
  notify: vi.fn(),
  scores: vi.fn(),
  score: vi.fn(),
  beatmap: vi.fn(),
  profile: vi.fn(),
  insert: vi.fn(),
  winner: vi.fn(),
  ledger: vi.fn(),
  finalize: vi.fn(),
  attempt: vi.fn(),
}))
vi.mock("../src/db.js", () => ({
  pool: {
    query: mocks.read,
    connect: async () => ({ query: mocks.query, release: mocks.release }),
  },
}))
vi.mock("../src/repos/beatmapHunts.js", () => ({
  findHunt: mocks.find,
  reinforceTarget: mocks.reinforce,
  listAttemptUserIds: mocks.recipients,
  getCurrentSeason: async () => 1,
  getSpendableBalance: async () => 10000,
  insertLedger: mocks.ledger,
  insertHunt: mocks.insert,
  findBestQualifyingAttempt: mocks.winner,
  assignFinalPlacements: vi.fn(),
  finalizeChallengeHunt: mocks.finalize,
  listTopPlacements: async () => [],
  findExistingAttemptForScore: async () => null,
  insertAttempt: mocks.attempt,
}))
vi.mock("../src/repos/guild.js", () => ({
  getGuildProfile: mocks.profile,
  incrementGuildStats: vi.fn(),
}))
vi.mock("../src/services/guildNotifications.js", () => ({
  notify: mocks.notify,
}))
vi.mock("../src/services/guildProgression.js", () => ({
  maybePromoteGuildPlayer: vi.fn(),
}))
vi.mock("../src/services/guildWar.js", () => ({
  getActiveWar: vi.fn(),
  hasWarSummons: vi.fn(),
}))
vi.mock("../src/services/osu.js", () => ({
  fetchUserScoresForDifficulty: mocks.scores,
  fetchScoreById: mocks.score,
  fetchBeatmapAnyStatus: mocks.beatmap,
  ScoreNotFound: class extends Error {},
}))

import {
  createHunt,
  expireHunt,
  importHuntScore,
  reinforceHuntTarget,
} from "../src/services/beatmapHunts.js"

describe("Hunter’s Mark and target defense", () => {
  let hunt: Record<string, unknown>
  const score = {
    osuScoreId: 123,
    userId: 42,
    osuUserId: 42,
    username: "Target",
    beatmapId: 99,
    beatmapsetId: 9,
    title: "Map",
    artist: "Artist",
    difficultyName: "Hard",
    ruleset: "osu",
    score: 950000,
    accuracy: 99,
    maxCombo: 1000,
    misses: 0,
    mods: "HD",
    passed: true,
    pp: 100,
    rank: "A",
    endedAt: null,
  }
  beforeEach(() => {
    vi.resetAllMocks()
    hunt = {
      id: "hunt",
      status: "ACTIVE",
      hunt_type: "SNIPE_SCORE",
      target_score_user_id: 42,
      target_score_data: { score: 900000 },
      beatmap_id: 99,
      poster_user_id: 7,
      title: "Map",
      reinforce_count: 0,
      expires_at: new Date(Date.now() + 60000),
      bounty_dzp: 500,
      escrowed_dzp: 500,
      requirements: { requiredMods: ["HD"], exactMods: true, maxMisses: 1 },
    }
    mocks.read.mockImplementation(async (sql: string) => ({
      rows: sql.includes("osu_id")
        ? [{ osu_id: 42 }]
        : [
            {
              tier: "BEGINNER",
              tier_order: 1,
              min_stars: 0,
              min_bounty_dzp: 100,
            },
          ],
    }))
    mocks.query.mockImplementation(async (sql: string) => ({
      rows: sql.includes("WHERE osu_id")
        ? [{ id: 1 }]
        : sql.includes("SELECT username")
          ? [{ username: "Poster" }]
          : [],
    }))
    mocks.find.mockImplementation(async () => hunt)
    mocks.profile.mockResolvedValue({
      registration_status: "ACTIVE",
      onboarding_completed: true,
      kingdom: "RE_ESTIZE",
    })
    mocks.scores.mockResolvedValue([score])
    mocks.score.mockResolvedValue(score)
    mocks.recipients.mockResolvedValue([1, 7, 8, 8])
    mocks.insert.mockResolvedValue("hunt")
    mocks.beatmap.mockResolvedValue({
      difficultyId: 99,
      modeInt: 0,
      mapStatus: "ranked",
      stars: 3,
      title: "Map",
    })
  })
  it("blocks target self-claim before importing a score", async () => {
    await expect(importHuntScore(1, "hunt", "123")).rejects.toThrow(
      "cannot claim",
    )
    expect(mocks.score).not.toHaveBeenCalled()
  })
  it("reinforces atomically and notifies each poster/hunter once, excluding the target", async () => {
    await reinforceHuntTarget(1, "hunt")
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("FOR UPDATE"),
      ["hunt"],
    )
    expect(mocks.reinforce).toHaveBeenCalledWith(
      "hunt",
      expect.objectContaining({ score: 950000, userId: 42 }),
      expect.anything(),
    )
    expect(mocks.notify.mock.calls.map((call) => call[1])).toEqual([7, 8])
    expect(mocks.query).toHaveBeenCalledWith("COMMIT")
    expect(mocks.release).toHaveBeenCalled()
  })
  it.each([
    ["non-target", { target_score_user_id: 43 }, "Only the targeted"],
    ["expired", { expires_at: new Date(0) }, "expired"],
    ["closed", { status: "CLAIMED" }, "not active"],
    ["challenge", { hunt_type: "BEATMAP_CHALLENGE" }, "Only the targeted"],
  ])("rejects %s reinforcement", async (_name, changes, message) => {
    Object.assign(hunt, changes)
    await expect(reinforceHuntTarget(1, "hunt")).rejects.toThrow(message)
    expect(mocks.reinforce).not.toHaveBeenCalled()
    expect(mocks.query).toHaveBeenCalledWith("ROLLBACK")
  })
  it("rejects equal scores, missing scores, unmet conditions and false ownership", async () => {
    mocks.scores.mockResolvedValue([{ ...score, score: 900000 }])
    await expect(reinforceHuntTarget(1, "hunt")).rejects.toThrow(
      "strictly better",
    )
    mocks.scores.mockResolvedValue([])
    await expect(reinforceHuntTarget(1, "hunt")).rejects.toThrow("No new score")
    mocks.scores.mockResolvedValue([{ ...score, mods: "HDHR" }])
    await expect(reinforceHuntTarget(1, "hunt")).rejects.toThrow("requirements")
    mocks.scores.mockResolvedValue([score])
    mocks.score.mockResolvedValue({ ...score, userId: 43 })
    await expect(reinforceHuntTarget(1, "hunt")).rejects.toThrow(
      "does not belong",
    )
    expect(mocks.reinforce).not.toHaveBeenCalled()
  })
  it("emits Hunter’s Mark only for a SNIPE targeting a different local user", async () => {
    const input = {
      difficultyId: 99,
      bountyDzp: 500,
      requirements: {},
      description: "",
      targetScoreInput: "123",
    }
    await createHunt(7, { ...input, huntType: "SNIPE_SCORE" })
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      1,
      "HUNT_TARGET_MARKED",
      expect.any(String),
      expect.objectContaining({ huntId: "hunt" }),
    )
    mocks.notify.mockClear()
    await createHunt(1, { ...input, huntType: "SNIPE_SCORE" })
    await createHunt(1, { ...input, huntType: "BEAT_MY_SCORE" })
    await createHunt(1, { ...input, huntType: "BEATMAP_CHALLENGE" })
    expect(mocks.notify).not.toHaveBeenCalled()
  })
  it("locks the user before the Guild profile when creating a Hunt", async () => {
    const input = {
      difficultyId: 99,
      bountyDzp: 500,
      requirements: {},
      description: "",
      targetScoreInput: "",
    }

    await createHunt(1, { ...input, huntType: "BEATMAP_CHALLENGE" })

    const userLockCall = mocks.query.mock.calls.findIndex(([sql]) =>
      String(sql).includes("FROM users WHERE id = $1 FOR UPDATE"),
    )
    expect(userLockCall).toBeGreaterThanOrEqual(0)
    expect(mocks.query.mock.invocationCallOrder[userLockCall]).toBeLessThan(
      mocks.profile.mock.invocationCallOrder[0],
    )
  })
  it("returns escrow on expiry exactly once", async () => {
    hunt.expires_at = new Date(0)
    mocks.winner.mockResolvedValue(null)
    await expireHunt("hunt")
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      7,
      "HUNT_ESCROW_REFUNDED",
      expect.any(String),
      expect.objectContaining({ bountyDzp: 500 }),
    )
    hunt.status = "EXPIRED"
    mocks.notify.mockClear()
    await expireHunt("hunt")
    expect(mocks.notify).not.toHaveBeenCalled()
  })
  it("expires an unpaid tier upgrade and returns the original escrow", async () => {
    hunt.status = "PENDING_UPGRADE"
    hunt.expires_at = new Date(0)
    hunt.upgrade_required_dzp = 250
    mocks.winner.mockResolvedValue(null)
    await expireHunt("hunt")
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("status = 'PENDING_UPGRADE'"),
      ["hunt"],
    )
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      7,
      "HUNT_ESCROW_REFUNDED",
      expect.stringContaining("upgrade window"),
      expect.objectContaining({ bountyDzp: 500 }),
    )
  })
  it("rechecks the locked target when reinforcement races with an import", async () => {
    hunt.target_score_user_id = 43
    mocks.find
      .mockResolvedValueOnce(hunt)
      .mockResolvedValueOnce({ ...hunt, target_score_data: { score: 960000 } })
    expect(await importHuntScore(1, "hunt", "123")).toMatchObject({
      qualifies: false,
      failureReason: "Score did not beat the target score",
    })
    expect(mocks.attempt).toHaveBeenCalledWith(
      expect.objectContaining({ qualifies: false }),
      expect.anything(),
    )
  })
  it("rechecks Guild transit state under the user lock before recording an import", async () => {
    hunt.target_score_user_id = 43
    mocks.profile
      .mockResolvedValueOnce({
        registration_status: "ACTIVE",
        onboarding_completed: true,
        kingdom: "RE_ESTIZE",
      })
      .mockResolvedValueOnce({
        registration_status: "ACTIVE",
        onboarding_completed: true,
        kingdom: "RE_ESTIZE",
        travel_destination: "BAHARUTH",
      })
    await expect(importHuntScore(1, "hunt", "123")).rejects.toThrow(
      "sealed during your 8-hour transit",
    )
    expect(mocks.query).toHaveBeenCalledWith(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [1],
    )
    expect(mocks.attempt).not.toHaveBeenCalled()
    expect(mocks.query).toHaveBeenCalledWith("ROLLBACK")
  })
  it("notifies the bounty winner and other hunters on expiry", async () => {
    hunt.expires_at = new Date(0)
    mocks.winner.mockResolvedValue({ id: "attempt", user_id: 8 })
    mocks.query.mockImplementation(async (sql: string) => ({
      rows: sql.startsWith("SELECT user_id, final_placement")
        ? [{ user_id: 9, final_placement: 2, guild_exp_delta: 50 }]
        : [],
    }))
    await expireHunt("hunt")
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      8,
      "HUNT_BOUNTY_WON",
      expect.any(String),
      expect.objectContaining({ bountyDzp: 500 }),
    )
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      9,
      "HUNT_SNIPED",
      expect.any(String),
      expect.objectContaining({ placement: 2 }),
    )
  })
})
