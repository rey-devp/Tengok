import { useEffect, useRef } from 'react'
import { colorizeIntensityData, pointRadius } from '../../lib/heatmapCanvasUtils.js'

/**
 * Heatmap overlay: renders weighted points (0..1 normalized) on a canvas
 * using an offscreen intensity buffer + gradient colorization.
 *
 * The intensity buffer starts fully transparent; gradients are added
 * additively and the finished buffer is normalized against its own
 * maximum, so color reflects relative density (see
 * docs/PLAN-HEATMAP-RENDER-FIX.md).
 */
export default function HeatmapCanvas({
  points = [],
  mode = 'click',
  opacity = 0.85,
  className = '',
}) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    // getBoundingClientRect() can return fractional sizes; canvas backing
    // stores are integers, so work with the floored pixel dimensions.
    const width = Math.floor(rect.width)
    const height = Math.floor(rect.height)
    if (!width || !height) return
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, width, height)
    if (!points.length) return

    const off = document.createElement('canvas')
    off.width = width
    off.height = height
    const offCtx = off.getContext('2d')
    // Start transparent: only gradient coverage contributes intensity.
    offCtx.clearRect(0, 0, width, height)
    offCtx.globalCompositeOperation = 'lighter'

    for (const p of points) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
      const cx = p.x * width
      const cy = p.y * height
      const r = pointRadius(width, { mode, weight: p.weight })
      const alpha = Math.round(70 + p.weight * 150) / 255
      const g = offCtx.createRadialGradient(cx, cy, 0, cx, cy, r)
      g.addColorStop(0, `rgba(255,255,255,${alpha})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      offCtx.fillStyle = g
      offCtx.beginPath()
      offCtx.arc(cx, cy, r, 0, Math.PI * 2)
      offCtx.fill()
    }

    const src = offCtx.getImageData(0, 0, width, height)
    const colored = colorizeIntensityData(src.data, width, height)
    ctx.putImageData(new ImageData(colored.data, width, height), 0, 0)
  }, [points, mode])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      style={{ opacity }}
    />
  )
}
