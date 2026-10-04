import { describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock("../src/db.js", () => ({ pool: { query: mocks.query } }))

import { completeTravel } from "../src/repos/guild.js"

describe("Guild travel completion", () => {
  it("uses one atomic arrival-guarded update instead of a released row lock", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ user_id: 55, kingdom: "BAHARUTH", travel_destination: null }] })

    const result = await completeTravel(55, { query: mocks.query } as never)

    expect(result.kingdom).toBe("BAHARUTH")
    expect(mocks.query).toHaveBeenCalledTimes(2)
    expect(String(mocks.query.mock.calls[0][0])).toContain("travel_arrives_at <= now()")
    expect(String(mocks.query.mock.calls[0][0])).toContain("RETURNING *")
  })
})
