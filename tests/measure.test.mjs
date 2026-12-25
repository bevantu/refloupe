import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {
  clampPoint,
  colorHistogram,
  contrastRatio,
  formatAspectRatio,
  formatInspectorSummary,
  guideSpacings,
  hexToRgb,
  measure,
  measureSegment,
  relativeLuminance,
  rgbToHex,
  rgbToHsl,
  samplePixel,
  snapPoint,
  wcagRating,
} from '../src/shared/measure.ts'

test('whole-image colorHistogram & measure count visible pixels without mutating input', () => {
  const pixels = Uint8ClampedArray.from([
    255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 0,
  ])
  const copy = pixels.slice()
  assert.deepEqual(measure(pixels, 5, 1), {
    swatches: [
      { hex: '#FF0000', share: 75 },
      { hex: '#00FF00', share: 25 },
    ],
    boxes: [],
  })
  assert.deepEqual(copy, pixels)
  assert.deepEqual(measure(new Uint8ClampedArray(4 * 32 * 32), 32, 32), { swatches: [], boxes: [] })

  const many = Uint8ClampedArray.from(Array.from({ length: 20 }, (_, i) => [12 * i, 0, 0, 255]).flat())
  const swatches = colorHistogram(many, 20, 1)
  assert.equal(swatches.length, 12)
  assert.equal(
    swatches.reduce((sum, item) => sum + item.share, 0),
    60,
  )
  assert.throws(() => measure(pixels, 1, 4), RangeError)
  assert.throws(() => measure(pixels, -5, -1), RangeError)
})

test('colorHistogram extracts dominant colors on realistic rasterized UI', async () => {
  const svg = `<svg width="400" height="300" xmlns="http://www.w3.org/2000/svg">
    <rect width="400" height="300" fill="#1C1C1C"/>
    <rect x="24" y="24" width="200" height="120" rx="16" fill="#FE5C38"/>
    <rect x="24" y="160" width="352" height="60" rx="12" fill="#282828"/>
  </svg>`
  const { data, info } = await sharp(Buffer.from(svg))
    .webp({ quality: 92 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const res = measure(
    new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    info.width,
    info.height,
  )
  assert.deepEqual(res.boxes, [])
  assert.ok(res.swatches.length >= 3)
  assert.ok(res.swatches.every((s) => s.share > 0 && s.share <= 100))
})

test('ruler geometry: clampPoint, snapPoint, formatAspectRatio, and measureSegment with DPR', () => {
  assert.deepEqual(clampPoint({ x: -12.4, y: 500.6 }, 400, 300), { x: 0, y: 300 })

  // Horizontal snap
  assert.deepEqual(snapPoint({ x: 100, y: 100 }, { x: 240, y: 115 }, 400, 300), { x: 240, y: 100 })
  // Vertical snap
  assert.deepEqual(snapPoint({ x: 100, y: 100 }, { x: 110, y: 220 }, 400, 300), { x: 100, y: 220 })
  // 1:1 diagonal snap clamped within bounds
  assert.deepEqual(snapPoint({ x: 100, y: 100 }, { x: 180, y: 220 }, 400, 300), { x: 220, y: 220 })

  assert.equal(formatAspectRatio(0, 100), '')
  assert.equal(formatAspectRatio(160, 160), '1:1')
  assert.equal(formatAspectRatio(320, 180), '16:9')
  assert.equal(formatAspectRatio(400, 300), '4:3')
  assert.equal(formatAspectRatio(500, 200), '2.5:1')

  const reading = measureSegment({ x: 20, y: 40 }, { x: 220, y: 140 }, 1000, 500, 2)
  assert.equal(reading.width, 200)
  assert.equal(reading.height, 100)
  assert.equal(reading.scaledWidth, 100)
  assert.equal(reading.scaledHeight, 50)
  assert.equal(reading.widthPct, 20)
  assert.equal(reading.heightPct, 20)
  assert.equal(reading.aspectRatio, '2:1')
  assert.ok(Math.abs(reading.distance - Math.hypot(200, 100)) < 1e-6)
  assert.ok(Math.abs(reading.scaledDistance - Math.hypot(200, 100) / 2) < 1e-6)
  assert.ok(reading.angleDeg > 26 && reading.angleDeg < 27)
})

test('guideSpacings deduplicates, sorts, and calculates spans and percentages', () => {
  const spans = guideSpacings([400, 100, 100, -10, 1000], 1000, 2)
  assert.deepEqual(spans, [
    { from: 0, to: 100, px: 100, scaledPx: 50, pct: 10 },
    { from: 100, to: 400, px: 300, scaledPx: 150, pct: 30 },
    { from: 400, to: 1000, px: 600, scaledPx: 300, pct: 60 },
  ])
  assert.deepEqual(guideSpacings([], 1000), [])
})

test('pixel sampling, color conversions, and WCAG 2.1 contrast calculation', () => {
  const pixels = Uint8ClampedArray.from([
    255,
    88,
    40,
    255, // (0,0) #FF5828
    17,
    18,
    15,
    255, // (1,0) #11120F
    255,
    255,
    255,
    255, // (0,1) #FFFFFF
    0,
    0,
    0,
    255, // (1,1) #000000
  ])
  const p0 = samplePixel(pixels, 2, 2, -5, 0)
  assert.equal(p0.x, 0)
  assert.equal(p0.y, 0)
  assert.equal(p0.hex, '#FF5828')
  assert.equal(p0.rgbText, 'rgb(255, 88, 40)')
  assert.deepEqual(rgbToHsl(255, 88, 40), { h: 13, s: 100, l: 58 })
  assert.equal(rgbToHex(17, 18, 15), '#11120F')
  assert.deepEqual(hexToRgb('#FF5828'), { r: 255, g: 88, b: 40 })
  assert.equal(hexToRgb('invalid'), null)

  assert.equal(relativeLuminance(0, 0, 0), 0)
  assert.ok(Math.abs(relativeLuminance(255, 255, 255) - 1) < 1e-6)
  assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 1e-6)
  assert.equal(contrastRatio('#FF5828', '#FF5828'), 1)

  const blackOnOrange = contrastRatio('#11120F', '#FF5828')
  assert.ok(blackOnOrange > 5.5 && blackOnOrange < 7)
  assert.deepEqual(wcagRating(blackOnOrange), {
    aaNormal: true,
    aaLarge: true,
    aaaNormal: false,
    aaaLarge: true,
    grade: 'AA',
  })
  assert.equal(wcagRating(21).grade, 'AAA')
  assert.equal(wcagRating(3.5).grade, 'AA 大字')
  assert.equal(wcagRating(2.1).grade, '未达标')
})

test('formatInspectorSummary outputs clean readable summary with rulers, guides, and contrast', () => {
  const text = formatInspectorSummary({
    width: 1440,
    height: 1050,
    dpr: 2,
    rulers: [measureSegment({ x: 40, y: 80 }, { x: 440, y: 280 }, 1440, 1050, 2)],
    hGuides: [120],
    vGuides: [48, 1392],
    fgHex: '#11120F',
    bgHex: '#FF5828',
  })
  assert.match(text, /1440 × 1050 px.*2× 倍率/)
  assert.match(text, /200 × 100 px.*400 × 200 px/)
  assert.match(text, /垂直参考线 X: 48px, 1392px/)
  assert.match(text, /水平参考线 Y: 120px/)
  assert.match(text, /WCAG AA/)
})
