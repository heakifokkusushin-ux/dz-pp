import express from 'express'
import { describe, expect, it } from 'vitest'
import { rateLimit } from '../src/middleware/rateLimit.js'
import { requestJson } from './http.js'

function appForLimit(limit: number) {
  const app = express()
  const limiter = rateLimit({ limit, windowMs: 60_000, what: 'comparisons', key: (req) => req.ip })
  app.get('/compare', limiter, (_req, res) => res.json({ ok: true }))
  return app
}

describe('IP-keyed rate limiting', () => {
  it('limits public requests without requiring an authenticated account', async () => {
    const app = appForLimit(2)

    expect((await requestJson(app, 'GET', '/compare')).status).toBe(200)
    expect((await requestJson(app, 'GET', '/compare')).status).toBe(200)
    const blocked = await requestJson(app, 'GET', '/compare')

    expect(blocked.status).toBe(429)
    expect(blocked.json.error).toContain('Too many comparisons')
  })
})
