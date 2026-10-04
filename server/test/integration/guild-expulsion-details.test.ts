import express from 'express'
import { describe, expect, it, vi } from 'vitest'
import { requestJson } from '../http.js'

const mocks = vi.hoisted(() => ({ provideDetails: vi.fn() }))

vi.mock('../../src/middleware/auth.js', () => ({
  requireGuildMember: (req: any, _res: any, next: any) => { req.user = { id: 11, country_code: 'DZ' }; next(); },
  requireAuth: (req: any, _res: any, next: any) => { req.user = { id: 11, country_code: 'DZ' }; next(); },
  optionalAuth: (_req: any, _res: any, next: any) => next(),
}))

vi.mock('../../src/middleware/guildAccess.js', () => ({
  requireGuildMember: (req: any, _res: any, next: any) => { req.user = { id: 11, country_code: 'DZ' }; next(); },
}))

vi.mock('../../src/services/guildParties.js', () => ({
  GuildPartyRuleError: class extends Error {},
  provideGuildExpulsionReviewDetails: mocks.provideDetails,
}))

vi.mock('../../src/services/beatmapHunts.js', () => ({ GuildRuleError: class extends Error {} }))
vi.mock('../../src/repos/guild.js', () => ({}))
vi.mock('../../src/services/guildQuestDesk.js', () => ({}))
vi.mock('../../src/services/guildGateTests.js', () => ({}))
vi.mock('../../src/services/guildWar.js', () => ({ GuildWarRuleError: class extends Error {} }))

import guildRouter from '../../src/routes/guild.js'

function appForGuild() {
  const app = express()
  app.use(express.json())
  app.use('/api/guild', guildRouter)
  return app
}

describe('Guild expulsion review details route', () => {
  it('passes the authenticated leader and submitted details to the service', async () => {
    mocks.provideDetails.mockResolvedValueOnce({ ok: true, status: 'PENDING' })

    const response = await requestJson(
      appForGuild(),
      'POST',
      '/api/guild/party/expulsion-reviews/review-1/details',
      { details: 'The member repeatedly ignored the agreed party rules.' },
    )

    expect(response.status).toBe(200)
    expect(response.json).toEqual({ ok: true, status: 'PENDING' })
    expect(mocks.provideDetails).toHaveBeenCalledWith(11, 'review-1', 'The member repeatedly ignored the agreed party rules.')
  })
})
