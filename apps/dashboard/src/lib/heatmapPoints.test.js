import { describe, expect, test } from 'bun:test'
import { toPoints } from './heatmapPoints.js'

describe('toPoints', () => {
  test('uses document coordinates when available', () => {
    const points = toPoints(
      [{ pageX: 600, pageY: 1200, documentW: 1200, documentH: 2400, x: 0, y: 0, viewportW: 100, viewportH: 100 }],
      'click',
    )
    expect(points).toEqual([{ x: 0.5, y: 0.5, weight: 0.7 }])
  })

  test('drops legacy events without viewport or document dimensions', () => {
    const points = toPoints(
      [
        { x: 400, y: 350 },
        { x: 417, y: 299, pageX: null, pageY: null, documentW: null, documentH: null },
      ],
      'click',
    )
    expect(points).toEqual([])
  })

  test('drops scroll events without a finite depth', () => {
    expect(toPoints([{ scrollDepth: null }, { scrollDepth: 40 }], 'scroll')).toHaveLength(5)
    expect(toPoints([{ scrollDepth: Number.NaN }], 'scroll')).toEqual([])
  })
})
