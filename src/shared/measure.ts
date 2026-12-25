// Pure pixel inspection, color-science, and geometry helpers for the original image inspector.
export type MeasuredBox = {
  x: number
  y: number
  w: number
  h: number
  hex: string
  radius: number | null
  confidence: '高' | '中' | '低'
}
export type Measurement = {
  swatches: { hex: string; share: number }[]
  boxes: MeasuredBox[]
}

export type Point = { x: number; y: number }

export type RulerReading = {
  x1: number
  y1: number
  x2: number
  y2: number
  dx: number
  dy: number
  width: number
  height: number
  distance: number
  angleDeg: number
  widthPct: number
  heightPct: number
  aspectRatio: string
  scaledWidth: number
  scaledHeight: number
  scaledDistance: number
}

export type GuideSpacing = {
  from: number
  to: number
  px: number
  scaledPx: number
  pct: number
}

export type SampledColor = {
  x: number
  y: number
  r: number
  g: number
  b: number
  a: number
  hex: string
  hsl: { h: number; s: number; l: number }
  rgbText: string
  hslText: string
}

export type WcagRating = {
  aaNormal: boolean
  aaLarge: boolean
  aaaNormal: boolean
  aaaLarge: boolean
  grade: 'AAA' | 'AA' | 'AA 大字' | '未达标'
}

type Tone = { r: number; g: number; b: number; count: number }

const bucket = (p: Uint8ClampedArray, i: number) =>
  ((p[i] >> 3) << 10) | ((p[i + 1] >> 3) << 5) | (p[i + 2] >> 3)
const distance = (a: Tone, b: Tone) => Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => clamp(Math.round(n), 0, 255)
  return '#' + ((c(r) << 16) | (c(g) << 8) | c(b)).toString(16).toUpperCase().padStart(6, '0')
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = clamp(r, 0, 255) / 255
  const gn = clamp(g, 0, 255) / 255
  const bn = clamp(b, 0, 255) / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (max === rn) h = ((gn - bn) / d) % 6
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  h = Math.round(h * 60)
  if (h < 0) h += 360
  if (h >= 360) h -= 360
  return { h, s: Math.round(s * 100), l: Math.round(l * 100) }
}

// Quantize and merge nearby occupied bins. Unreported colors remain in the denominator.
export function colorHistogram(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): { hex: string; share: number }[] {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height * 4 !== pixels.length
  ) {
    throw new RangeError('图片像素和宽高不一致。')
  }
  const bins: (Tone | undefined)[] = new Array(32768)
  let total = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 180) continue
    const id = bucket(pixels, i)
    const t = bins[id] ?? (bins[id] = { r: 0, g: 0, b: 0, count: 0 })
    t.count++
    t.r += pixels[i]
    t.g += pixels[i + 1]
    t.b += pixels[i + 2]
    total++
  }
  if (!total) return []
  const ids: number[] = []
  for (let i = 0; i < bins.length; i++) {
    const t = bins[i]
    if (!t) continue
    t.r = Math.round(t.r / t.count)
    t.g = Math.round(t.g / t.count)
    t.b = Math.round(t.b / t.count)
    ids.push(i)
  }
  ids.sort((a, b) => bins[b]!.count - bins[a]!.count)
  const tones: Tone[] = []
  for (const id of ids) {
    const t = bins[id]!
    let best = -1
    let d = 8
    for (let i = 0; i < tones.length; i++) {
      const diff = distance(t, tones[i])
      if (diff < d) {
        best = i
        d = diff
      }
    }
    if (best < 0) {
      if (tones.length >= 64) continue
      tones.push(t)
    } else {
      tones[best].count += t.count
    }
  }
  return tones
    .slice()
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((t) => ({ hex: rgbToHex(t.r, t.g, t.b), share: Math.floor((10000 * t.count) / total) / 100 }))
    .filter((s) => s.share > 0)
}

export function measure(pixels: Uint8ClampedArray, width: number, height: number): Measurement {
  return { swatches: colorHistogram(pixels, width, height), boxes: [] }
}

export function clampPoint(p: Point, width: number, height: number): Point {
  const w = Math.max(0, width)
  const h = Math.max(0, height)
  return {
    x: clamp(Math.round(p.x), 0, w),
    y: clamp(Math.round(p.y), 0, h),
  }
}

export function snapPoint(start: Point, current: Point, width: number, height: number): Point {
  const s = clampPoint(start, width, height)
  const c = clampPoint(current, width, height)
  const dx = c.x - s.x
  const dy = c.y - s.y
  const adx = Math.abs(dx)
  const ady = Math.abs(dy)
  // tan(22.5 deg) ~= 0.4142: snap to horizontal, vertical, or 1:1 diagonal/square.
  if (ady < adx * 0.4142) return { x: c.x, y: s.y }
  if (adx < ady * 0.4142) return { x: s.x, y: c.y }
  const sx = dx >= 0 ? 1 : -1
  const sy = dy >= 0 ? 1 : -1
  const maxX = sx > 0 ? width - s.x : s.x
  const maxY = sy > 0 ? height - s.y : s.y
  const len = Math.min(Math.max(adx, ady), maxX, maxY)
  return clampPoint({ x: s.x + sx * len, y: s.y + sy * len }, width, height)
}

const KNOWN_RATIOS: [number, number][] = [
  [1, 1],
  [4, 3],
  [3, 4],
  [3, 2],
  [2, 3],
  [16, 9],
  [9, 16],
  [16, 10],
  [10, 16],
  [21, 9],
  [5, 4],
  [4, 5],
  [2, 1],
  [1, 2],
]

export function formatAspectRatio(w: number, h: number): string {
  if (!(w > 0 && h > 0)) return ''
  const ratio = w / h
  for (const [rw, rh] of KNOWN_RATIOS) {
    const target = rw / rh
    if (Math.abs(ratio - target) / target <= 0.015) return `${rw}:${rh}`
  }
  const clean = (n: number) => String(Number(n.toFixed(2)))
  return w >= h ? `${clean(w / h)}:1` : `1:${clean(h / w)}`
}

export function measureSegment(start: Point, end: Point, imgW: number, imgH: number, dpr = 1): RulerReading {
  const scale = dpr > 0 && Number.isFinite(dpr) ? dpr : 1
  const p1 = clampPoint(start, imgW, imgH)
  const p2 = clampPoint(end, imgW, imgH)
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const width = Math.abs(dx)
  const height = Math.abs(dy)
  const distance = Math.hypot(dx, dy)
  const angleDeg = width === 0 && height === 0 ? 0 : (Math.atan2(height, width) * 180) / Math.PI
  return {
    x1: p1.x,
    y1: p1.y,
    x2: p2.x,
    y2: p2.y,
    dx,
    dy,
    width,
    height,
    distance,
    angleDeg,
    widthPct: imgW > 0 ? (width / imgW) * 100 : 0,
    heightPct: imgH > 0 ? (height / imgH) * 100 : 0,
    aspectRatio: formatAspectRatio(width, height),
    scaledWidth: width / scale,
    scaledHeight: height / scale,
    scaledDistance: distance / scale,
  }
}

export function guideSpacings(positions: number[], totalPx: number, dpr = 1): GuideSpacing[] {
  if (!(totalPx > 0)) return []
  const scale = dpr > 0 && Number.isFinite(dpr) ? dpr : 1
  const sorted = [
    ...new Set(positions.map((n) => Math.round(n)).filter((n) => Number.isFinite(n) && n > 0 && n < totalPx)),
  ].sort((a, b) => a - b)
  if (!sorted.length) return []
  const edges = [0, ...sorted, totalPx]
  const spans: GuideSpacing[] = []
  for (let i = 0; i < edges.length - 1; i++) {
    const from = edges[i]
    const to = edges[i + 1]
    const px = to - from
    spans.push({
      from,
      to,
      px,
      scaledPx: px / scale,
      pct: (px / totalPx) * 100,
    })
  }
  return spans
}

export function samplePixel(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
): SampledColor {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height * 4 !== pixels.length
  ) {
    throw new RangeError('图片像素和宽高不一致。')
  }
  const px = clamp(Math.round(x), 0, width - 1)
  const py = clamp(Math.round(y), 0, height - 1)
  const idx = (py * width + px) * 4
  const r = pixels[idx]
  const g = pixels[idx + 1]
  const b = pixels[idx + 2]
  const a = pixels[idx + 3]
  const hex = rgbToHex(r, g, b)
  const hsl = rgbToHsl(r, g, b)
  return {
    x: px,
    y: py,
    r,
    g,
    b,
    a,
    hex,
    hsl,
    rgbText: `rgb(${r}, ${g}, ${b})`,
    hslText: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
  }
}

export function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (v: number) => {
    const c = clamp(v, 0, 255) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA)
  const b = hexToRgb(hexB)
  if (!a || !b) return 1
  const l1 = relativeLuminance(a.r, a.g, a.b)
  const l2 = relativeLuminance(b.r, b.g, b.b)
  const light = Math.max(l1, l2)
  const dark = Math.min(l1, l2)
  return (light + 0.05) / (dark + 0.05)
}

export function wcagRating(ratio: number): WcagRating {
  const r = Number.isFinite(ratio) ? ratio : 1
  const aaNormal = r >= 4.5
  const aaLarge = r >= 3.0
  const aaaNormal = r >= 7.0
  const aaaLarge = r >= 4.5
  const grade: WcagRating['grade'] = aaaNormal ? 'AAA' : aaNormal ? 'AA' : aaLarge ? 'AA 大字' : '未达标'
  return { aaNormal, aaLarge, aaaNormal, aaaLarge, grade }
}

const fmt = (n: number) => String(Number(n.toFixed(1)))

export function formatInspectorSummary(input: {
  width: number
  height: number
  dpr: number
  rulers: RulerReading[]
  hGuides: number[]
  vGuides: number[]
  fgHex?: string
  bgHex?: string
}): string {
  const { width, height, dpr, rulers, hGuides, vGuides, fgHex, bgHex } = input
  const scale = dpr > 0 && Number.isFinite(dpr) ? dpr : 1
  const lines = [
    `原图检查 · ${width} × ${height} px` +
      (scale !== 1
        ? `（按 ${scale}× 倍率换算逻辑尺寸：${fmt(width / scale)} × ${fmt(height / scale)} px）`
        : ''),
  ]
  if (rulers.length) {
    lines.push('标尺量测：')
    rulers.forEach((r, i) => {
      const dim =
        scale !== 1
          ? `${fmt(r.scaledWidth)} × ${fmt(r.scaledHeight)} px（原图 ${r.width} × ${r.height} px）`
          : `${r.width} × ${r.height} px`
      const dist = scale !== 1 ? `${fmt(r.scaledDistance)} px` : `${fmt(r.distance)} px`
      const ratioPart = r.aspectRatio ? ` · 比例 ${r.aspectRatio}` : ''
      lines.push(
        `- #${i + 1} ${dim}（占图宽 ${fmt(r.widthPct)}% · 占图高 ${fmt(r.heightPct)}% · 斜距 ${dist}${ratioPart}）`,
      )
    })
  }
  const hSorted = [...new Set(hGuides.map((n) => Math.round(n)).filter((n) => n > 0 && n < height))].sort(
    (a, b) => a - b,
  )
  const vSorted = [...new Set(vGuides.map((n) => Math.round(n)).filter((n) => n > 0 && n < width))].sort(
    (a, b) => a - b,
  )
  if (vSorted.length) {
    const gaps = guideSpacings(vSorted, width, scale).map((g) => `${fmt(g.scaledPx)}px(${fmt(g.pct)}%)`)
    lines.push(`垂直参考线 X: ${vSorted.map((x) => x + 'px').join(', ')} · 分段间距: ${gaps.join(' | ')}`)
  }
  if (hSorted.length) {
    const gaps = guideSpacings(hSorted, height, scale).map((g) => `${fmt(g.scaledPx)}px(${fmt(g.pct)}%)`)
    lines.push(`水平参考线 Y: ${hSorted.map((y) => y + 'px').join(', ')} · 分段间距: ${gaps.join(' | ')}`)
  }
  if (fgHex && bgHex) {
    const ratio = contrastRatio(fgHex, bgHex)
    const rating = wcagRating(ratio)
    lines.push(`配色对比度：前景色 ${fgHex} / 背景色 ${bgHex} = ${ratio.toFixed(2)}:1（WCAG ${rating.grade}）`)
  }
  return lines.join('\n')
}
