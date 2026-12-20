import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { measure } from '../src/shared/measure.ts'

async function sample(content, width = 220, height = 220, format = 'raw') {
  let image = sharp(
    Buffer.from(
      `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#1C1C1C"/><g fill="#FE5C38">${content}</g></svg>`,
    ),
  )
  if (format !== 'raw') image = sharp(await image[format]({ quality: 92 }).toBuffer())
  const pixels = await image.ensureAlpha().raw().toBuffer()
  return measure(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length), width, height)
}
const card = (x, y, w, h, r, fill = '#FE5C38') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
function verify(box, x, y, w, h, r) {
  assert.ok(box)
  for (const [key, expected] of Object.entries({ x, y, w, h, radius: r })) {
    assert.ok(
      Number.isInteger(box[key]) && Math.abs(box[key] - expected) <= (key === 'radius' ? 2 : 1),
      `expected ${key} near ${expected}, got ${JSON.stringify(box)}`,
    )
  }
}

test('whole-image shares count visible pixels including unlisted colors, without changing the input', () => {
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
  const result = measure(many, 20, 1)
  assert.equal(result.swatches.length, 12)
  assert.equal(
    result.swatches.reduce((sum, item) => sum + item.share, 0),
    60,
  )
  assert.throws(() => measure(pixels, 1, 4), RangeError)
  assert.throws(() => measure(pixels, -5, -1), RangeError)
})
test('flat cards, pills and circular controls keep independent pixel sizes and radii', async () => {
  for (const [w, h, r] of [
    [140, 110, 0],
    [156, 88, 6],
    [142, 72, 12],
    [145, 141, 20],
    [136, 50, 15],
    [152, 48, 24],
    [68, 68, 34],
    [164, 164, 82],
  ]) {
    const { boxes } = await sample(card(24, 22, w, h, r))
    assert.equal(boxes.length, 1)
    verify(boxes[0], 24, 22, w, h, r)
  }
})
test('compressed multi-screen image measures the original pixels, not a preview or CSS size', async () => {
  const scene =
    card(123, 401, 422, 212, 19) +
    card(1705, 349, 207, 212, 20, '#705afe') +
    card(1922, 349, 206, 212, 20, '#318cd6') +
    card(671, 665, 421, 61, 18, '#282828') +
    card(2255, 1106, 206, 46, 14, '#282828') +
    card(2606, 973, 70, 70, 35) +
    '<path d="M2634 996l19 12-19 12Z" fill="white"/><circle cx="467" cy="520" r="48" fill="white"/>'
  const { boxes } = await sample(scene, 2800, 1628, 'webp')
  for (const rect of [
    [123, 401, 422, 212, 19],
    [1705, 349, 207, 212, 20],
    [1922, 349, 206, 212, 20],
    [671, 665, 421, 61, 18],
    [2255, 1106, 206, 46, 14],
    [2606, 973, 70, 70, 35],
  ]) {
    verify(
      boxes.find((b) => Math.abs(b.x - rect[0]) <= 1),
      ...rect,
    )
  }
})
test('nearby backgrounds and text do not merge components or invent a universal corner', async () => {
  const { boxes, swatches } = await sample(
    card(12, 20, 192, 54, 8, '#282828') +
      card(12, 81, 192, 54, 17, '#282828') +
      '<rect x="58" y="44" width="58" height="6" fill="white"/>',
    220,
    160,
    'jpeg',
  )
  assert.equal(boxes.length, 2)
  verify(
    boxes.find((b) => b.y === 20),
    12,
    20,
    192,
    54,
    8,
  )
  verify(
    boxes.find((b) => b.y === 81),
    12,
    81,
    192,
    54,
    17,
  )
  assert.ok(swatches.every((s) => s.share > 0 && s.share <= 100))
})
test('cropping, gradients, angled edges, asymmetry and non-circular shoulders do not yield confident radii', async () => {
  for (const item of [
    card(-10, 30, 170, 140, 16),
    '<path d="M30 30 h140 l30 140 h-140z"/>',
    '<path d="M50 30 h100 l20 20 v100 l-20 20 h-100 l-20 -20 v-100z"/>',
    '<path d="M30 30 h140 v120 q0 20-20 20 h-100q-20 0 -20 -20z"/>',
    '<path d="M80 30 h40C167 30 170 32 170 80V120C170 167 168 170 120 170H80 C33 170 30 168 30 120V80C30 33 32 30 80 30Z"/>',
    '<defs><linearGradient id="g"><stop offset="0" stop-color="#102030"/><stop offset="1" stop-color="#feb4dc"/></linearGradient></defs><rect x="30" y="30" width="140" height="140" fill="url(#g)"/>',
  ]) {
    const { boxes } = await sample(item)
    assert.ok(
      boxes.every((b) => b.radius === null && b.confidence === '低'),
      item,
    )
  }
})
test('limits repeated detections while retaining visually distinct smaller controls', async () => {
  const many = Array.from({ length: 36 }, (_, i) => card(25, 10 + 36 * i, 207, 32, 9)).join('')
  const { boxes } = await sample(many + card(250, 35, 35, 35, 17, '#43A7D6'), 320, 1320)
  assert.equal(boxes.length, 24)
  verify(
    boxes.find((b) => b.hex === '#43A7D6'),
    250,
    35,
    35,
    35,
    17,
  )
})
test('tight same-color grids retain the narrow gap instead of merging adjacent cards', async () => {
  for (const gap of [1, 2, 3]) {
    const { boxes } = await sample(card(24, 20, 210, 180, 18) + card(234 + gap, 20, 210, 180, 18), 500, 300)
    assert.equal(boxes.length, 2)
    const [left, right] = boxes.sort((a, b) => a.x - b.x)
    assert.equal(right.x - (left.x + left.w), gap)
  }
})
