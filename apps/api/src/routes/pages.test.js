import { describe, expect, test } from 'bun:test'
import { getDataQuality, pickScreenshot } from './pages.js'

const shots = [
  {
    id: 'desktop-old',
    viewportW: 1280,
    viewportH: 800,
    device: 'desktop',
    capturedAt: '2026-12-23T01:00:00Z',
  },
  {
    id: 'desktop-new',
    viewportW: 1440,
    viewportH: 900,
    device: 'desktop',
    capturedAt: '2026-12-23T02:00:00Z',
  },
  {
    id: 'mobile',
    viewportW: 390,
    viewportH: 844,
    device: 'mobile',
    capturedAt: '2026-12-23T03:00:00Z',
  },
]

describe('getDataQuality', () => {
  test('classifies the session-count boundaries', () => {
    expect(getDataQuality({ sessions: 0 }).status).toBe('no_data')
    expect(getDataQuality({ sessions: 1 }).status).toBe('limited')
    expect(getDataQuality({ sessions: 9 }).status).toBe('limited')
    expect(getDataQuality({ sessions: 10 }).status).toBe('collecting')
    expect(getDataQuality({ sessions: 99 }).status).toBe('collecting')
    expect(getDataQuality({ sessions: 100 }).status).toBe('ready')
    expect(getDataQuality({ sessions: 150 }).status).toBe('ready')
  })

  test('respects a custom threshold and reports progress', () => {
    const quality = getDataQuality({ sessions: 25, clicks: 40 }, 50)
    expect(quality.status).toBe('collecting')
    expect(quality.readyThreshold).toBe(50)
    expect(quality.progress).toBe(0.5)
    expect(quality.clicks).toBe(40)
  })

  test('passes truncated through', () => {
    expect(getDataQuality({ sessions: 120, truncated: true }).truncated).toBe(true)
  })
})

describe('pickScreenshot', () => {
  test('returns null without candidates', () => {
    expect(pickScreenshot([])).toBeNull()
  })

  test('prefers requested device and closest viewport width', () => {
    expect(pickScreenshot(shots, { device: 'desktop', viewportW: 1400 })?.id).toBe('desktop-new')
    expect(pickScreenshot(shots, { device: 'mobile' })?.id).toBe('mobile')
  })

  test('returns null when requested device has no screenshot', () => {
    expect(pickScreenshot([shots[0]], { device: 'mobile' })).toBeNull()
  })

  test('prefers captures on/before asOf, falling back to latest', () => {
    expect(pickScreenshot(shots, { device: 'desktop', asOf: '2026-12-23T01:30:00Z' })?.id).toBe(
      'desktop-old',
    )
    expect(pickScreenshot(shots, { device: 'desktop', asOf: '2026-12-23T00:00:00Z' })?.id).toBe(
      'desktop-new',
    )
  })

  test('prefers desktop when device is all', () => {
    expect(pickScreenshot(shots, { device: 'all' })?.id).toBe('desktop-new')
  })

  test('infers device from legacy width when device column is missing', () => {
    const legacy = [{ ...shots[2], id: 'legacy-mobile', device: undefined }]
    expect(pickScreenshot(legacy, { device: 'mobile' })?.id).toBe('legacy-mobile')
  })
})
