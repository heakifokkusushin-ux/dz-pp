import { describe, expect, it } from "vitest"
import {
  dominantSeal,
  groupByDay,
  newSince,
  notificationPresentation,
  type GuildNotification,
} from "./guildNotifications"

const letter = (
  id: number,
  kind = "HUNT_TARGET_MARKED",
  read_at: string | null = null,
): GuildNotification => ({
  id,
  kind,
  read_at,
  title: "Letter",
  body: "Body",
  payload: {},
  created_at: "2026-10-02T12:00:00Z",
})
describe("Courier correspondence", () => {
  it("maps every ledger and summons without adding takeover modals", () => {
    expect(notificationPresentation(letter(1)).seal).toBe("red")
    expect(notificationPresentation(letter(1, "LOAN_DUE_SOON")).seal).toBe(
      "gold",
    )
    expect(notificationPresentation(letter(1, "WAR_SUMMONS")).seal).toBe("blue")
    expect(
      notificationPresentation(letter(1, "PARTY_MEMBER_JOINED")).seal,
    ).toBe("silver")
    expect(notificationPresentation(letter(1, "REPORT_RESOLVED")).seal).toBe(
      "black",
    )
    expect(
      notificationPresentation(letter(1, "GUILD_RANK_ADJUSTED")).delivery,
    ).toBe("summons")
    expect(
      notificationPresentation(letter(1, "HUNT_TARGET_MARKED")).action,
    ).toBe("View & Reinforce Target")
  })
  it("only queues newly arriving unread letters in chronological order", () => {
    expect(
      newSince([letter(1)], [
        letter(4, "WAR_SUMMONS", "read"),
        letter(3),
        letter(2),
        letter(1),
      ]),
    ).toEqual([letter(2), letter(3)])
  })
  it("uses the dominant unread seal and ignores opened letters", () => {
    expect(
      dominantSeal([
        letter(1),
        letter(2, "LOAN_DUE_SOON"),
        letter(3, "LOAN_DUE_SOON"),
        letter(4, "HUNT_SNIPED", "read"),
      ]),
    ).toBe("gold")
    expect(dominantSeal([])).toBe("gold")
  })
  it("groups letters by local calendar day", () => {
    expect(
      groupByDay([letter(1)], new Date("2026-10-02T13:00:00Z"))[0][0],
    ).toBe("Today")
    expect(
      groupByDay([letter(1)], new Date("2026-10-03T13:00:00Z"))[0][0],
    ).toBe("Yesterday")
  })
})
