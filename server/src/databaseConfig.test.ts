import pg from "pg"
import { describe, expect, it } from "vitest"
import { databaseConfig } from "./databaseConfig.js"

describe("database certificate policy", () => {
  it.each(["disable", "no-verify", "require", "verify-full"])(
    "enforces verification despite sslmode=%s",
    (mode) => {
      const config = databaseConfig(
        `postgres://user:pass@localhost/test?sslmode=${mode}&uselibpqcompat=true&application_name=review`,
        { NODE_ENV: "production", DATABASE_SSL_CA: "first\\nsecond" },
      )
      const client = new pg.Client(config)
      expect(client.ssl).toEqual({
        rejectUnauthorized: true,
        ca: "first\nsecond",
      })
      expect(
        new URL(config.connectionString!).searchParams.get("application_name"),
      ).toBe("review")
    },
  )

  it("allows local development without TLS and enforces explicit DATABASE_SSL", () => {
    const url = "postgres://localhost/test"
    expect(databaseConfig(url, { NODE_ENV: "test" })).toEqual({
      connectionString: url,
    })
    expect(
      databaseConfig(url + "?ssl=false", { DATABASE_SSL: "true" }).ssl,
    ).toEqual({ rejectUnauthorized: true })
  })
})
