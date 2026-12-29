// Blue -> green -> yellow -> orange -> red
export const HEATMAP_PALETTE = [
  [0, [59, 130, 246]],
  [0.35, [34, 197, 94]],
  [0.6, [234, 179, 8]],
  [0.8, [249, 115, 22]],
  [1, [239, 68, 68]],
]

const RADIUS_FRACTION = {
  click: 0.035,
  scroll: 0.06,
  move: 0.028,
}

/**
 * Radius (in px) for one heatmap point.
 *
 * Based on canvas *width* only, so a tall full-page screenshot does not
 * inflate it. Unknown modes fall back to the click radius.
 */
export function pointRadius(width, { mode = 'click', weight = 0.7 } = {}) {
  const fraction = RADIUS_FRACTION[mode] ?? RADIUS_FRACTION.click
  const base = Math.max(8, width * fraction)
  const scale = 0.6 + Math.min(1, Math.max(0, weight))
  return base * scale
}

/**
 * Map a normalized intensity (0..1) to an output alpha (0..255) with a
 * soft curve: faint coverage stays translucent so the screenshot remains
 * readable, while the densest point reaches the cap.
 */
export function outputAlpha(t, maxOutputAlpha = 255) {
  const clamped = Math.min(1, Math.max(0, t))
  const cap = Math.min(255, Math.max(0, maxOutputAlpha))
  return Math.round(cap * Math.pow(clamped, 0.75))
}

export function colorAt(t) {
  const clamped = Math.min(1, Math.max(0, t))
  for (let i = 1; i < HEATMAP_PALETTE.length; i++) {
    const [p1, c1] = HEATMAP_PALETTE[i - 1]
    const [p2, c2] = HEATMAP_PALETTE[i]
    if (clamped <= p2) {
      const f = (clamped - p1) / (p2 - p1)
      return [0, 1, 2].map((j) => Math.round(c1[j] + (c2[j] - c1[j]) * f))
    }
  }
  return HEATMAP_PALETTE[HEATMAP_PALETTE.length - 1][1]
}

/**
 * Find the maximum alpha (0..255) in raw RGBA data.
 * Returns 0 when every pixel is fully transparent.
 */
export function findMaxAlpha(data) {
  let max = 0
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > max) max = data[i]
  }
  return max
}

/**
 * Convert a raw intensity buffer (alpha channel) into colored RGBA output.
 *
 * Intensities are normalized against the maximum alpha present in the
 * buffer, so the densest area reaches the hottest palette color and
 * everything else is colored relative to it. Fully transparent pixels
 * stay transparent.
 *
 * Returns a plain `{ width, height, data }` object so the math can be
 * unit-tested outside the browser; callers wrap it in `ImageData` when
 * drawing to a canvas.
 *
 * `maxOutputAlpha` caps the rendered opacity (0..255) at the hottest point.
 */
export function colorizeIntensityData(data, width, height, maxOutputAlpha = 255) {
  const w = Math.floor(width)
  const h = Math.floor(height)
  const out = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }
  const maxAlpha = findMaxAlpha(data)
  if (maxAlpha === 0) return out

  const cap = Math.min(255, Math.max(0, maxOutputAlpha))
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]
    if (!alpha) continue
    const t = alpha / maxAlpha
    const [r, g, b] = colorAt(t)
    out.data[i] = r
    out.data[i + 1] = g
    out.data[i + 2] = b
    out.data[i + 3] = outputAlpha(t, cap)
  }
  return out
}
