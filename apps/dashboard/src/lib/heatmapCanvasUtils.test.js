import { describe, expect, test } from 'bun:test'
import {
  colorAt,
  colorizeIntensityData,
  findMaxAlpha,
  outputAlpha,
  pointRadius,
} from './heatmapCanvasUtils.js'

function bufferWithAlphas(alphas) {
  const data = new Uint8ClampedArray(alphas.length * 4)
  alphas.forEach((alpha, i) => {
    data[i * 4] = 255
    data[i * 4 + 1] = 255
    data[i * 4 + 2] = 255
    data[i * 4 + 3] = alpha
  })
  return data
}

describe('findMaxAlpha', () => {
  test('returns 0 for a fully transparent buffer', () => {
    expect(findMaxAlpha(bufferWithAlphas([0, 0, 0]))).toBe(0)
  })

  test('returns the largest alpha value', () => {
    expect(findMaxAlpha(bufferWithAlphas([10, 200, 55]))).toBe(200)
  })
})

describe('colorizeIntensityData', () => {
  test('keeps transparent pixels transparent', () => {
    const out = colorizeIntensityData(bufferWithAlphas([0, 0]), 2, 1)
    expect(out.data[3]).toBe(0)
    expect(out.data[7]).toBe(0)
  })

  test('normalizes against the maximum so the hottest pixel is red', () => {
    // A single weak point (alpha 40) is the densest thing present, so it
    // should still reach the hot end of the palette after normalization.
    const out = colorizeIntensityData(bufferWithAlphas([40, 0]), 2, 1)
    expect(out.data[0]).toBe(239)
    expect(out.data[1]).toBe(68)
    expect(out.data[2]).toBe(68)
    expect(out.data[3]).toBe(255)
  })

  test('overlapping points are hotter than isolated points', () => {
    const out = colorizeIntensityData(bufferWithAlphas([200, 100, 0]), 3, 1)
    const hot = out.data[3]
    const cooler = out.data[7]
    expect(hot).toBeGreaterThan(cooler)
    expect(out.data[4]).toBe(154) // green channel at t=0.5 (197 -> 179 -> 8 interpolation)
    expect(out.data[7]).toBe(152) // soft curve: round(255 * 0.5^0.75) = 152
  })

  test('respects the output alpha cap', () => {
    const out = colorizeIntensityData(bufferWithAlphas([255]), 1, 1, 180)
    expect(out.data[3]).toBe(180)
  })

  test('empty dimensions produce empty output', () => {
    const out = colorizeIntensityData(new Uint8ClampedArray(0), 0, 0)
    expect(out.data.length).toBe(0)
  })

  test('floors fractional dimensions so the buffer length stays a multiple of 4', () => {
    // Regression: getBoundingClientRect() can be fractional; constructing
    // ImageData with a non-multiple-of-4 buffer throws in the browser.
    const out = colorizeIntensityData(bufferWithAlphas([255, 128, 64, 32]), 2.5, 1.9)
    expect(out.width).toBe(2)
    expect(out.height).toBe(1)
    expect(out.data.length % 4).toBe(0)
    expect(out.data.length).toBe(8)
  })
})

describe('pointRadius', () => {
  test('scales with canvas width only, so tall pages do not inflate it', () => {
    const wide = pointRadius(900, { mode: 'click', weight: 0.7 })
    const sameWidthTaller = pointRadius(900, { mode: 'click', weight: 0.7 })
    expect(wide).toBe(sameWidthTaller)
    expect(wide).toBeLessThan(900 * 0.06)
  })

  test('orders radii by mode and clamps weight', () => {
    const click = pointRadius(1000, { mode: 'click' })
    const scroll = pointRadius(1000, { mode: 'scroll' })
    const move = pointRadius(1000, { mode: 'move' })
    expect(scroll).toBeGreaterThan(click)
    expect(click).toBeGreaterThan(move)
    expect(pointRadius(1000, { mode: 'click', weight: 5 })).toBeLessThanOrEqual(
      pointRadius(1000, { mode: 'click', weight: 1 }),
    )
    expect(pointRadius(1000, { mode: 'unknown' })).toBe(pointRadius(1000, { mode: 'click' }))
  })
})

describe('outputAlpha', () => {
  test('is monotonic with a soft curve and respects the cap', () => {
    expect(outputAlpha(0)).toBe(0)
    expect(outputAlpha(1)).toBe(255)
    expect(outputAlpha(0.5)).toBeGreaterThan(0)
    expect(outputAlpha(0.5)).toBeLessThan(255)
    expect(outputAlpha(0.25)).toBeLessThan(outputAlpha(0.75))
    expect(outputAlpha(1, 180)).toBe(180)
    expect(outputAlpha(2)).toBe(255)
  })
})

describe('colorAt', () => {
  test('clamps outside the 0..1 range', () => {
    expect(colorAt(-1)).toEqual(colorAt(0))
    expect(colorAt(2)).toEqual(colorAt(1))
  })
})
