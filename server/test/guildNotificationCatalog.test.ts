import { describe, expect, it, vi } from "vitest"
import type { PoolClient } from "pg"
vi.mock("../src/repos/guild.js", () => ({ createNotification: vi.fn() }))
import { createNotification } from "../src/repos/guild.js"
import {
  notificationCatalog,
  notify,
} from "../src/services/guildNotifications.js"

describe("Guild notification catalog", () => {
  it("preserves existing kinds and assigns all five seals", () => {
    expect(
      new Set(Object.values(notificationCatalog).map((entry) => entry.seal))
        .size,
    ).toBe(5)
    expect(notificationCatalog.GUILD_RANK_ADJUSTED.delivery).toBe("summons")
    expect(notificationCatalog.LOAN_ISSUED.ledger).toBe("Treasury")
    expect(notificationCatalog.HUNT_TARGET_MARKED.delivery).toBe("toast")
    expect(notificationCatalog.WAR_SUMMONS.delivery).toBe("toast")
  })
  it("writes through the caller’s transaction with a catalog title", async () => {
    const client = {} as PoolClient
    await notify(client, 7, "HUNT_TARGET_MARKED", "A bounty was posted.", {
      huntId: "hunt",
    })
    expect(createNotification).toHaveBeenCalledWith(
      7,
      "HUNT_TARGET_MARKED",
      "Hunter’s Mark",
      "A bounty was posted.",
      { huntId: "hunt" },
      client,
    )
  })
})
