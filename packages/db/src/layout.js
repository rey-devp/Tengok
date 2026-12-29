export const LAYOUT_CLASSES = ['mobile', 'tablet', 'desktop-small', 'desktop', 'desktop-large']

/** Classify a CSS viewport width into a layout class. */
export function layoutClassOf(width) {
  const w = Number(width)
  if (!Number.isFinite(w) || w <= 0) return null
  if (w < 640) return 'mobile'
  if (w < 1024) return 'tablet'
  if (w < 1280) return 'desktop-small'
  if (w < 1920) return 'desktop'
  return 'desktop-large'
}

export function layoutRange(layoutClass) {
  switch (layoutClass) {
    case 'mobile':
      return [{ min: 0 }, { max: 639 }]
    case 'tablet':
      return [{ min: 640 }, { max: 1023 }]
    case 'desktop-small':
      return [{ min: 1024 }, { max: 1279 }]
    case 'desktop':
      return [{ min: 1280 }, { max: 1919 }]
    case 'desktop-large':
      return [{ min: 1920 }]
    default:
      return []
  }
}
