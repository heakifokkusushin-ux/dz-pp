import express from 'express'
import { describe, expect, it, vi } from 'vitest'
import { requestJson } from '../http.js'

const mocks = vi.hoisted(() => ({
  lockReview: vi.fn(),
  lockParty: vi.fn(),
  listMembers: vi.fn(),
  removeMember: vi.fn(),
  updateReview: vi.fn(),
  notify: vi.fn(),
}))

vi.mock('../../src/middleware/auth.js', () => ({
  requireAdmin: (req: any, _res: any, next: any) => {
    req.user = { id: 1, is_admin: true }
    next()
  },
}))

vi.mock('../../src/repos/guildParties.js', () => ({
  lockGuildExpulsionReview: mocks.lockReview,
  lockParty: mocks.lockParty,
  listMembers: mocks.listMembers,
  removeMember: mocks.removeMember,
  updateGuildExpulsionReview: mocks.updateReview,
  listGuildExpulsionReviews: vi.fn(),
  createPartyQuestTemplate: vi.fn(),
  listJoinRequests: vi.fn(),
}))

vi.mock('../../src/db.js', () => ({
  pool: {
    connect: vi.fn(async () => ({
      query: vi.fn(async (sql: string) => ({ rows: sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK' ? [] : [] })),
      release: vi.fn(),
    })),
    query: vi.fn(),
  },
}))

vi.mock('../../src/services/guildNotifications.js', () => ({
  notify: mocks.notify,
}))

vi.mock('../../src/services/beatmapHunts.js', () => ({
  GuildRuleError: class extends Error {},
  adminApproveFinalExam: vi.fn(),
  adminOverrideHuntTier: vi.fn(),
  adminSetPlayerRank: vi.fn(),
  reconcileDueLoans: vi.fn(),
}))

vi.mock('../../src/repos/guild.js', () => ({}))
vi.mock('../../src/repos/beatmapHunts.js', () => ({}))
vi.mock('../../src/services/guildProgression.js', () => ({}))
vi.mock('../../src/services/osu.js', () => ({
  fetchBeatmapAnyStatus: vi.fn(),
}))
vi.mock('../../src/services/guildWar.js', () => ({}))

import guildAdminRouter from '../../src/routes/guildAdmin.js'

function appForGuildAdmin() {
  const app = express()
  app.use(express.json())
  app.use('/api/guild/admin', guildAdminRouter)
  return app
}

describe('Guild admin expulsion review freshness', () => {
  it('does not remove a reviewed target that has become the Party Leader', async () => {
    mocks.lockReview.mockResolvedValueOnce({
      id: 'review-1',
      party_id: 'party-1',
      target_user_id: 22,
      requested_by: 11,
      status: 'PENDING',
    })
    mocks.lockParty.mockResolvedValueOnce({ id: 'party-1', leader_user_id: 22 })
    mocks.listMembers.mockResolvedValueOnce([
      { user_id: 11 },
      { user_id: 22 },
    ])

    const response = await requestJson(
      appForGuildAdmin(),
      'POST',
      '/api/guild/admin/party-expulsion-reviews/review-1/APPROVED_EXPELLED',
    )

    expect(response.status).toBe(409)
    expect(response.json).toEqual({
      error: 'That expulsion review is stale because the target is now the Party Leader.',
    })
    expect(mocks.removeMember).not.toHaveBeenCalled()
    expect(mocks.updateReview).not.toHaveBeenCalled()
  })

  it('does not remove a reviewed target that has already left the Party', async () => {
    mocks.lockReview.mockResolvedValueOnce({
      id: 'review-2',
      party_id: 'party-2',
      target_user_id: 22,
      requested_by: 11,
      status: 'PENDING',
    })
    mocks.lockParty.mockResolvedValueOnce({ id: 'party-2', leader_user_id: 11 })
    mocks.listMembers.mockResolvedValueOnce([{ user_id: 11 }])

    const response = await requestJson(
      appForGuildAdmin(),
      'POST',
      '/api/guild/admin/party-expulsion-reviews/review-2/APPROVED_EXPELLED',
    )

    expect(response.status).toBe(409)
    expect(response.json).toEqual({
      error: 'That expulsion review is stale because the target is no longer a party member.',
    })
    expect(mocks.removeMember).not.toHaveBeenCalled()
    expect(mocks.updateReview).not.toHaveBeenCalled()
  })
})
