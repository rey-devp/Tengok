import { useEffect, useRef } from 'react'

// Blue -> green -> yellow -> orange -> red
const PALETTE = [
  [0, [59, 130, 246]],
  [0.35, [34, 197, 94]],
  [0.6, [234, 179, 8]],
  [0.8, [249, 115, 22]],
  [1, [239, 68, 68]],
]

function colorAt(t) {
  for (let i = 1; i < PALETTE.length; i++) {
    const [p1, c1] = PALETTE[i - 1]
    const [p2, c2] = PALETTE[i]
    if (t <= p2) {
      const f = (t - p1) / (p2 - p1)
      return [0, 1, 2].map((j) => Math.round(c1[j] + (c2[j] - c1[j]) * f))
    }
  }
  return PALETTE[PALETTE.length - 1][1]
}

/**
 * Heatmap overlay: renders weighted points (0..1 normalized) on a canvas
 * using an offscreen intensity buffer + gradient colorization.
 */
export default function HeatmapCanvas({ points = [], opacity = 0.85, className = '' }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    canvas.width = width
    canvas.height = height

    const off = document.createElement('canvas')
    off.width = width
    off.height = height
    const ctx = off.getContext('2d')
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'

    const baseRadius = Math.max(24, Math.min(width, height) * 0.09)
    for (const p of points) {
      const cx = p.x * width
      const cy = p.y * height
      const r = baseRadius * (0.6 + p.weight)
      const alpha = Math.round(70 + p.weight * 150) / 255
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
      g.addColorStop(0, `rgba(255,255,255,${alpha})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
    }

    const src = ctx.getImageData(0, 0, width, height)
    const out = new ImageData(width, height)
    for (let i = 0; i < src.data.length; i += 4) {
      const a = src.data[i + 3] / 255
      if (a === 0) continue
      const [r, g, b] = colorAt(a)
      out.data[i] = r
      out.data[i + 1] = g
      out.data[i + 2] = b
      out.data[i + 3] = Math.min(255, a * 320)
    }

    const outCtx = canvas.getContext('2d')
    outCtx.clearRect(0, 0, width, height)
    outCtx.putImageData(out, 0, 0)
  }, [points])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      style={{ opacity }}
    />
  )
}
