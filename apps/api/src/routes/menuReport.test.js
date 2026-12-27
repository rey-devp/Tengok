import { describe, expect, test } from 'bun:test'
import { computeSessionSharePct, computeUsageTier } from './menuReport.js'

describe('computeSessionSharePct', () => {
  test('returns 0 when totalSessions is 0 or negative', () => {
    expect(computeSessionSharePct(5, 0)).toBe(0)
    expect(computeSessionSharePct(5, -2)).toBe(0)
  })

  test('rounds percentage to 1 decimal place', () => {
    expect(computeSessionSharePct(1, 3)).toBe(33.3)
    expect(computeSessionSharePct(1, 20)).toBe(5)
    expect(computeSessionSharePct(1, 4)).toBe(25)
  })
})

describe('computeUsageTier', () => {
  test('classifies high, medium, and low usage boundaries', () => {
    expect(computeUsageTier(25)).toBe('high')
    expect(computeUsageTier(60.5)).toBe('high')
    expect(computeUsageTier(24.9)).toBe('medium')
    expect(computeUsageTier(5)).toBe('medium')
    expect(computeUsageTier(4.9)).toBe('low')
    expect(computeUsageTier(0)).toBe('low')
  })
})
