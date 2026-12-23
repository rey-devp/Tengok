import { describe, expect, test } from 'bun:test'
import { parsePayload } from './collect.js'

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
