import { describe, expect, test } from 'bun:test'
import { classifyVisitorSessions, detectBrowser, parsePayload } from './collect.js'

describe('parsePayload', () => {
  test('parses JSON text sent by sendBeacon', () => {
    expect(parsePayload('{"events":[{"type":"click"}]}')).toEqual({
      events: [{ type: 'click' }],
    })
  })

  test('passes already-parsed objects through', () => {
    const payload = { events: [{ type: 'scroll' }] }
    expect(parsePayload(payload)).toBe(payload)
  })

  test('returns null for invalid JSON', () => {
    expect(parsePayload('not json')).toBeNull()
  })
})

describe('detectBrowser', () => {
  test('classifies common families', () => {
    expect(detectBrowser('Mozilla/5.0 Chrome/120.0 Safari/537.36')).toBe('chrome')
    expect(detectBrowser('Mozilla/5.0 Edg/120.0 Chrome/120.0')).toBe('edge')
    expect(detectBrowser('Mozilla/5.0 Firefox/121.0')).toBe('firefox')
    expect(detectBrowser('Mozilla/5.0 Safari/605.1')).toBe('safari')
    expect(detectBrowser('')).toBeNull()
  })
})

describe('classifyVisitorSessions', () => {
  const visitor = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const s1 = '11111111-1111-4111-8111-111111111111'
  const s2 = '22222222-2222-4222-8222-222222222222'

  test('first-ever session is new, second session is returning', () => {
    const result = classifyVisitorSessions(
      [
        { visitorId: visitor, sessionId: s2, startedAt: new Date(2000) },
        { visitorId: visitor, sessionId: s1, startedAt: new Date(1000) },
      ],
      new Map(),
    )
    expect(result.get(`${visitor}:${s1}`)).toBe('new')
    expect(result.get(`${visitor}:${s2}`)).toBe('returning')
  })

  test('continuation of a known session stays new-classified by its first session', () => {
    const existing = new Map([[visitor, new Map([[s1, new Date(500)]])]])
    const result = classifyVisitorSessions(
      [
        { visitorId: visitor, sessionId: s1, startedAt: new Date(1000) },
        { visitorId: visitor, sessionId: s2, startedAt: new Date(2000) },
      ],
      existing,
    )
    expect(result.get(`${visitor}:${s1}`)).toBe('new')
    expect(result.get(`${visitor}:${s2}`)).toBe('returning')
  })
})
