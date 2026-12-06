// @vitest-environment jsdom
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useCoreAppData } from "./useCoreAppData"

const api = vi.hoisted(() => ({
  rounds: { current: vi.fn() },
  submissions: { list: vi.fn(), mine: vi.fn() },
  votes: { my: vi.fn() },
  challenge: { beatmaps: vi.fn() },
  favorites: { list: vi.fn() },
  settings: { get: vi.fn() },
}))
vi.mock("../api/client", () => ({ api }))

let root: Root
let data: ReturnType<typeof useCoreAppData>
function Probe({ userId }: { userId: number | null }) {
  data = useCoreAppData(userId)
  return null
}
const ok = (data: unknown) => ({ ok: true, data })
async function render(userId: number | null) {
  await act(async () => root.render(createElement(Probe, { userId })))
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.resetAllMocks()
  api.rounds.current.mockResolvedValue(ok(null))
  api.submissions.list.mockResolvedValue(ok([{ id: 1, title: "Retained map" }]))
  api.submissions.mine.mockResolvedValue(ok([{ id: 1 }]))
  api.votes.my.mockResolvedValue(ok({ submissionId: 1 }))
  api.challenge.beatmaps.mockResolvedValue(ok([{ submissionId: 2 }]))
  api.favorites.list.mockResolvedValue(ok([{ difficultyId: 3 }]))
  api.settings.get.mockResolvedValue(ok({ label: "settings" }))
  root = createRoot(document.createElement("div"))
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe("core app data across sessions", () => {
  it("skips private endpoints for guests, then loads them when a session is restored", async () => {
    await render(null)
    await act(async () => data.refresh())
    expect(api.submissions.mine).not.toHaveBeenCalled()
    expect(api.votes.my).not.toHaveBeenCalled()
    expect(api.favorites.list).not.toHaveBeenCalled()
    await render(42)
    await act(async () => data.refresh())
    expect(data.mySubmissions).toEqual([{ id: 1 }])
    expect(data.myVote).toBe(1)
    expect(data.favorites).toEqual([{ difficultyId: 3 }])
    expect(data.maps[0].isVoted).toBe(true)
  })

  it("preserves loaded data during an API failure", async () => {
    await render(42)
    await act(async () => data.refresh())
    const before = data
    for (const group of Object.values(api))
      for (const request of Object.values(group)) {
        request.mockResolvedValue({
          ok: false,
          kind: "network",
          status: 0,
          error: "offline",
        })
      }
    await act(async () => data.refresh())
    expect(data.maps).toEqual(before.maps)
    expect(data.challengeBeatmaps).toEqual(before.challengeBeatmaps)
    expect(data.favorites).toEqual(before.favorites)
    expect(data.settings).toEqual(before.settings)
    expect(data.apiError).toContain("unavailable")
  })

  it("does not restore private data from an in-flight request after logout", async () => {
    await render(42)
    let finish: (value: unknown) => void
    api.submissions.mine.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const request = data.refresh()
    await render(null)
    await act(async () => {
      finish(ok([{ id: 99 }]))
      await request
    })
    expect(data.mySubmissions).toEqual([])
    expect(data.favorites).toEqual([])
    expect(data.myVote).toBeNull()
  })
})
