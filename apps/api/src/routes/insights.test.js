import { describe, expect, test } from 'bun:test'
import { hashShareToken, parseInsightFilters } from './insights.js'

describe('parseInsightFilters', () => {
  test('applies defaults for missing fields', () => {
    const filters = parseInsightFilters({})
    expect(filters.mode).toBe('click')
    expect(filters.device).toBe('all')
    expect(filters.range).toBe('30d')
    expect(filters.trafficSource).toBeNull()
    expect(filters.compareOn).toBe(false)
  })

  test('falls back to defaults for invalid stored values', () => {
    const filters = parseInsightFilters({ mode: 'bogus', range: '99x' })
    expect(filters.mode).toBe('click')
    expect(filters.range).toBe('30d')
  })

  test('keeps a valid traffic source', () => {
    const filters = parseInsightFilters({
      trafficSource: { kind: 'utm', value: 'google' },
      visitorType: 'new',
    })
    expect(filters.trafficSource).toEqual({ kind: 'utm', value: 'google' })
    expect(filters.visitorType).toBe('new')
  })
})

describe('hashShareToken', () => {
  test('hashes deterministically and differs per token', () => {
    expect(hashShareToken('abc')).toBe(hashShareToken('abc'))
    expect(hashShareToken('abc')).not.toBe(hashShareToken('abd'))
    expect(hashShareToken('abc')).not.toContain('abc')
  })
})
