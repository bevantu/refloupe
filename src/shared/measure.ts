// All distances refer to pixels of the supplied raster. A photographed device frame
// does not establish a CSS scale, and a circular fit cannot identify a design tool's
// corner smoothing setting.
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

type Tone = { r: number; g: number; b: number; count: number }
type Region = { x: number; y: number; w: number; h: number; tone: Tone; count: number }
const hex = ({ r, g, b }: Tone) => '#' + ((r << 16) | (g << 8) | b).toString(16).toUpperCase().padStart(6, '0')
const bucket = (p: Uint8ClampedArray, i: number) =>
  ((p[i] >> 3) << 10) | ((p[i + 1] >> 3) << 5) | (p[i + 2] >> 3)
const distance = (a: Tone, b: Tone) => Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))

// Quantize and merge nearby occupied bins. Do not normalize the top colors alone:
// unreported colors should still count toward the denominator.
function histogram(p: Uint8ClampedArray) {
  const bins: (Tone | undefined)[] = new Array(32768)
  let total = 0
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 180) continue
    const id = bucket(p, i),
      t = bins[id] ?? (bins[id] = { r: 0, g: 0, b: 0, count: 0 })
    t.count++
    t.r += p[i]
    t.g += p[i + 1]
    t.b += p[i + 2]
    total++
  }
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
  const tones: Tone[] = [],
    labels = new Uint8Array(32768)
  for (const id of ids) {
    const t = bins[id]!
    let best = -1,
      d = 8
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
      labels[id] = tones.length
    } else {
      tones[best].count += t.count
      labels[id] = best + 1
    }
  }
  const swatches = tones
    .slice()
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((t) => ({ hex: hex(t), share: Math.floor((10000 * t.count) / total) / 100 }))
    .filter((s) => s.share > 0)
  return { swatches, tones, labels }
}

// Subsample only to find candidate connected regions. The checks below go back to
// the original pixels, including on large screenshots.
function regions(
  p: Uint8ClampedArray,
  width: number,
  height: number,
  tones: Tone[],
  labels: Uint8Array,
  step: number,
) {
  const cols = Math.ceil(width / step),
    rows = Math.ceil(height / step),
    size = cols * rows
  const mask = new Uint8Array(size),
    queue = new Int32Array(size)
  for (let y = 0, i = 0; y < height; y += step)
    for (let x = 0; x < width; x += step, i++) {
      const a = (y * width + x) * 4
      if (p[a + 3] >= 180) mask[i] = labels[bucket(p, a)]
    }
  const found: Region[] = []
  const minArea = Math.max(196, Math.ceil((width * height) / 18000))
  for (let i = 0; i < size; i++) {
    const label = mask[i]
    if (!label) continue
    mask[i] = 0
    queue[0] = i
    let x0 = cols,
      y0 = rows,
      x1 = 0,
      y1 = 0,
      tail = 1
    for (let head = 0; head < tail; head++) {
      const j = queue[head],
        x = j % cols,
        y = (j / cols) | 0
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      if (x > 0 && mask[j - 1] === label) {
        queue[tail++] = j - 1
        mask[j - 1] = 0
      }
      if (x + 1 < cols && mask[j + 1] === label) {
        queue[tail++] = j + 1
        mask[j + 1] = 0
      }
      if (j >= cols && mask[j - cols] === label) {
        queue[tail++] = j - cols
        mask[j - cols] = 0
      }
      if (j + cols < size && mask[j + cols] === label) {
        queue[tail++] = j + cols
        mask[j + cols] = 0
      }
    }
    const x = x0 * step,
      y = y0 * step,
      w = (x1 - x0 + 1) * step,
      h = (y1 - y0 + 1) * step,
      count = tail * step * step
    if (count < minArea || x0 === 0 || y0 === 0 || x1 >= cols - 1 || y1 >= rows - 1) continue
    if (Math.min(w, h) < 14 || Math.max(w, h) > Math.min(w, h) * 18 || count < w * h * 0.47) continue
    found.push({ x, y, w, h, count, tone: tones[label - 1] })
  }
  return found.sort((a, b) => b.count - a.count).slice(0, 200)
}
function median(values: number[]) {
  values.sort((a, b) => a - b)
  return values[values.length >> 1]
}

function refine(
  p: Uint8ClampedArray,
  width: number,
  height: number,
  box: Region,
  step: number,
): MeasuredBox | undefined {
  const { tone } = box
  const offset = (x: number, y: number) => (y * width + x) * 4
  const delta = (i: number) =>
    Math.max(255 - p[i + 3], Math.abs(p[i] - tone.r), Math.abs(p[i + 1] - tone.g), Math.abs(p[i + 2] - tone.b))
  // Require a contrast edge well supported by rows on each side. Half-contrast
  // crossings reduce bias from anti-aliasing and compression ringing.
  function side(x: number, y: number, dx: number, dy: number, len: number) {
    const offsets: number[] = []
    // Sample the narrow central part of large circles, where the edge is
    // straight to within roughly a pixel, as well as rectangular flat sides.
    const span = Math.min(0.5, 3 / Math.sqrt(len))
    for (let j = 0; j < 25; j++) {
      const at = Math.floor((0.5 + span * (j / 24 - 0.5)) * len)
      const ox = x + at * Math.abs(dy),
        oy = y + at * Math.abs(dx)
      const sample = (t: number) => delta(offset(ox + t * dx, oy + t * dy))
      // Prefer a clean patch beyond the anti-aliased fringe. In tight grids the
      // far sample may already belong to the next card of the same color.
      let out = Math.min(3 + step, dx > 0 ? ox : dx < 0 ? width - ox - 1 : dy > 0 ? oy : height - oy - 1)
      while (out > 1 && (sample(-out) < 8 || sample(1 - out) < 8)) out--
      const contrast = Math.min(sample(-out), sample(Math.min(-1, 1 - out)))
      if (contrast < 8) continue
      const threshold = contrast * 0.5
      for (let t = Math.min(0, 2 - out); t <= step + 3; t++) {
        if (sample(t) < threshold && sample(t + 1) < threshold && Math.min(sample(t + 1), sample(t + 2)) < 8) {
          offsets.push(t)
          break
        }
      }
    }
    if (offsets.length < 12) return null
    offsets.sort((a, b) => a - b)
    const mid = offsets[offsets.length >> 2]
    if (offsets.filter((n) => Math.abs(n - mid) <= 1).length < 12) return null
    return mid
  }
  const left = side(box.x, box.y, 1, 0, box.h),
    right = side(box.x + box.w - 1, box.y, -1, 0, box.h)
  const top = side(box.x, box.y, 0, 1, box.w),
    bottom = side(box.x, box.y + box.h - 1, 0, -1, box.w)
  if (left === null || right === null || top === null || bottom === null) return
  const x = box.x + left,
    y = box.y + top,
    w = box.w - left - right,
    h = box.h - top - bottom
  const size = Math.min(w, h)
  if (x < 1 || y < 1 || x + w >= width || y + h >= height || size < 14) return
  const base = { x, y, w, h, hex: hex(tone) }
  // A circular corner passing through (u,v), measured inward from the corner
  // of the bounding box, has radius u+v+sqrt(2uv). Compare the fits along
  // several rays and across all four corners rather than extrapolating one point.
  const radii: number[] = []
  let badEdges = 0,
    longShoulders = 0
  for (const dx of [-1, 1])
    for (const dy of [-1, 1]) {
      const px = dx > 0 ? x : x + w - 1,
        py = dy > 0 ? y : y + h - 1
      const sample = (u: number, v: number) =>
        delta(offset(px + Math.max(-1, Math.min(w, u)) * dx, py + Math.max(-1, Math.min(h, v)) * dy))
      const outside = median([sample(-1, -1), sample(-1, 1), sample(1, -1)])
      if (outside < 7) continue
      const estimates: number[] = []
      for (const [ux, uy] of [
        [1, 0.33],
        [1, 0.62],
        [1, 1],
        [0.62, 1],
        [0.33, 1],
      ]) {
        for (let k = 0; k <= Math.ceil(size * 0.29); k++) {
          const a = Math.floor((k + 0.5) * ux),
            b = Math.floor((k + 0.5) * uy)
          const inner = sample(a, b)
          if (inner > Math.max(4, outside / 2)) continue
          if (k === 0) {
            estimates.push(0)
            break
          }
          const prev = sample(Math.floor((k - 0.5) * ux), Math.floor((k - 0.5) * uy))
          const frac = Math.max(0, Math.min(1, (prev - outside * 0.5) / (prev - inner || 1)))
          const u = (a + 0.5) * frac + (Math.floor((k - 0.5) * ux) + 0.5) * (1 - frac)
          const v = (b + 0.5) * frac + (Math.floor((k - 0.5) * uy) + 0.5) * (1 - frac)
          estimates.push(u + v + Math.sqrt(2 * u * v))
          break
        }
      }
      if (estimates.length >= 4) {
        const r = median(estimates)
        if (estimates.filter((v) => Math.abs(v - r) <= Math.max(2.1, 0.11 * r)).length < 4) continue
        radii.push(r)
        // Near-axis probes discriminate a curved shoulder from a diagonal bevel
        // with the same midpoint retreat. A weak fit is not a usable radius.
        if (r > 5) {
          let errors = 0
          for (const degree of [12, 18, 24, 30, 60, 66, 72, 78]) {
            const theta = (degree * Math.PI) / 180
            const d = Math.max(1.5, 0.026 * r)
            const crossing = (dist: number) =>
              sample(Math.floor(r - dist * Math.cos(theta)), Math.floor(r - dist * Math.sin(theta)))
            if (crossing(r + d) < outside * 0.38 || crossing(r - d) > outside * 0.62) errors++
          }
          if (errors >= 3) badEdges++
          // Long, smoothed transitions can match a circular arc on the diagonal
          // yet start bending much earlier where they meet a straight edge.
          if (r >= 12) {
            const at = Math.round(r - Math.sqrt(3 * r - 2.25) + Math.max(2, 0.035 * r))
            if (sample(1, at) > outside * 0.5) longShoulders++
            if (sample(at, 1) > outside * 0.5) longShoulders++
          }
        }
      }
    }
  if (radii.length < 2) return
  const radius = median(radii),
    error = Math.max(...radii.map((v) => Math.abs(v - radius)))
  if (
    radii.length < 4 ||
    badEdges >= 2 ||
    longShoulders >= 6 ||
    error > Math.max(2.5, 0.14 * radius) ||
    radius > size / 2 + 2
  )
    return { ...base, radius: null, confidence: '低' }
  return {
    ...base,
    radius: Math.min(Math.round(radius), Math.floor(size / 2)),
    confidence: !badEdges && longShoulders < 3 && error <= 1.5 && radius >= 5 ? '高' : '中',
  }
}

export function measure(pixels: Uint8ClampedArray, width: number, height: number): Measurement {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height * 4 !== pixels.length
  )
    throw new RangeError('图片像素和宽高不一致。')
  const { swatches, tones, labels } = histogram(pixels)
  const step = Math.max(1, Math.ceil(Math.sqrt((width * height) / 2_000_000)))
  const boxes: MeasuredBox[] = [],
    repeats: MeasuredBox[] = [],
    uncertain: MeasuredBox[] = []
  for (const candidate of regions(pixels, width, height, tones, labels, step)) {
    const result = refine(pixels, width, height, candidate, step)
    if (!result) continue
    if (result.radius === null) uncertain.push(result)
    else if (
      boxes.filter(
        (other) =>
          Math.abs(other.w - result.w) <= 2 && Math.abs(other.h - result.h) <= 2 && other.hex === result.hex,
      ).length >= 3
    )
      repeats.push(result)
    else boxes.push(result)
    if (boxes.length >= 24) break
  }
  return { swatches, boxes: [...boxes, ...repeats, ...uncertain].slice(0, 24) }
}
