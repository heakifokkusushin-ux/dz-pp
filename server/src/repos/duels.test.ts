import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
}))

vi.mock("../db.js", () => ({
  pool: {
    connect: mocks.connect,
    query: vi.fn(),
  },
}))

import { acceptDuel, createDuel } from "./duels.js"

function clientFor(
  queryImpl: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>,
) {
  return {
    query: vi.fn(queryImpl),
    release: vi.fn(),
  }
}

describe("duel balance reservation locking", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("locks the challenger balance owner before checking funds", async () => {
    const client = clientFor(async (sql) => {
      if (sql === "BEGIN" || sql === "COMMIT") return { rows: [] }
      if (sql.includes("FROM users WHERE id = $1 FOR UPDATE"))
        return { rows: [{ id: 7 }] }
      if (sql.includes("duel_rules_acceptance"))
        return { rows: [{ accepted: true }] }
      if (sql.includes("COALESCE((SELECT SUM(final_dzpp)"))
        return { rows: [{ balance: 100 }] }
      if (sql.includes("INSERT INTO duels"))
        return { rows: [{ id: 11 }] }
      if (sql.includes("INSERT INTO duel_ledger"))
        return { rows: [] }
      throw new Error("Unexpected query: " + sql)
    })
    mocks.connect.mockResolvedValueOnce(client)

    await createDuel(7, {
      difficultyId: 123,
      title: "Map",
      artist: "Artist",
      difficulty: "Hard",
      stars: 5,
      mods: "FM",
      requirement: "Best score",
      stake: 50,
    })

    const queries = client.query.mock.calls.map(([sql]) => sql as string)
    expect(
      queries.findIndex((sql) =>
        sql.includes("FROM users WHERE id = $1 FOR UPDATE"),
      ),
    ).toBeLessThan(
      queries.findIndex((sql) =>
        sql.includes("COALESCE((SELECT SUM(final_dzpp)"),
      ),
    )
  })

  it("locks the accepting user's balance owner before checking funds", async () => {
    const client = clientFor(async (sql) => {
      if (sql === "BEGIN" || sql === "COMMIT") return { rows: [] }
      if (sql.includes("FROM users WHERE id = $1 FOR UPDATE"))
        return { rows: [{ id: 8 }] }
      if (sql.includes("duel_rules_acceptance"))
        return { rows: [{ accepted: true }] }
      if (sql.includes("FROM duels d"))
        return {
          rows: [
            {
              id: 12,
              status: "open",
              challenger_user_id: 7,
              opponent_user_id: null,
              stake: 50,
              ends_at: new Date(Date.now() + 60_000),
            },
          ],
        }
      if (sql.includes("COALESCE((SELECT SUM(final_dzpp)"))
        return { rows: [{ balance: 100 }] }
      if (sql.includes("UPDATE duels SET opponent_user_id"))
        return { rows: [] }
      if (sql.includes("INSERT INTO duel_ledger"))
        return { rows: [] }
      throw new Error("Unexpected query: " + sql)
    })
    mocks.connect.mockResolvedValueOnce(client)

    await acceptDuel(8, 12)

    const queries = client.query.mock.calls.map(([sql]) => sql as string)
    expect(
      queries.findIndex((sql) =>
        sql.includes("FROM users WHERE id = $1 FOR UPDATE"),
      ),
    ).toBeLessThan(
      queries.findIndex((sql) =>
        sql.includes("COALESCE((SELECT SUM(final_dzpp)"),
      ),
    )
  })
})
