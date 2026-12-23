import { byteLimit, type Shot } from './model.ts'
export type Rect = { x: number; y: number; w: number; h: number }
export const mimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif']
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0').toUpperCase()
export function paletteOf(pixels: Uint8ClampedArray): string[] {
  const bins = new Map<number, number[]>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 180) continue
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4)
    const bin = bins.get(key) ?? [0, 0, 0, 0]
    bin[0] += r
    bin[1] += g
    bin[2] += b
    bin[3]++
    bins.set(key, bin)
  }
  const colors = Array.from(bins.values())
    .map(([r, g, b, n]) => [Math.round(r / n), Math.round(g / n), Math.round(b / n), n])
    .sort((a, b) => b[3] - a[3])
  const picked: number[][] = []
  for (const min of [68, 32, 16]) {
    for (const c of colors) {
      if (picked.length === 6) break
      if (picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) >= min)) picked.push(c)
    }
  }
  return picked.map(([r, g, b]) => hex((r << 16) + (g << 8) + b))
}
export async function encode(blob: Blob) {
  const data = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < data.length; i += 0x6000) s += String.fromCharCode(...data.subarray(i, i + 0x6000))
  return btoa(s)
}
export function decode(s: string, mime: string) {
  const bytes = atob(s)
  return new Blob([Uint8Array.from(bytes, (ch) => ch.charCodeAt(0))], { type: mime })
}
export function imageData(s: string) {
  const m = /^data:(image\/(?:jpeg|png|webp|avif|gif));base64,/.exec(s)
  if (!m || s.length > byteLimit * 1.4) throw Error('不支持这张图片，请试试框选。')
  return decode(s.slice(m[0].length), m[1])
}
async function bitmap(blob: Blob) {
  if (!blob.size || blob.size > byteLimit) throw Error('请选择不超过 20 MB 的图片。')
  if (!mimeTypes.includes(blob.type)) throw Error('支持 PNG、JPG、WebP、AVIF 和 GIF 首帧。')
  const bmp = await createImageBitmap(blob).catch(() => {
    throw Error('无法读取这张图片，请换一张或使用截图。')
  })
  if (!bmp.width || !bmp.height || bmp.width * bmp.height > 6e7) {
    bmp.close()
    throw Error('单张图片过大，请分段保存。')
  }
  return bmp
}
function draw(bmp: ImageBitmap, box: Rect, max: number) {
  const ratio = Math.min(1, max / Math.max(box.w, box.h))
  const c = new OffscreenCanvas(Math.max(1, Math.round(box.w * ratio)), Math.max(1, Math.round(box.h * ratio)))
  const ctx = c.getContext('2d', { alpha: false })!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(bmp, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height)
  return c
}
export async function prepare(blob: Blob, selection?: Rect): Promise<Shot> {
  const bmp = await bitmap(blob)
  try {
    const box = selection || { x: 0, y: 0, w: bmp.width, h: bmp.height }
    if (box.w < 16 || box.h < 16) throw Error('选择范围太小，请框选更大的区域。')
    const full = draw(bmp, box, 3840)
    const small = draw(bmp, box, 560)
    const sample = draw(bmp, box, 160)
    const palette = paletteOf(sample.getContext('2d')!.getImageData(0, 0, sample.width, sample.height).data)
    // Keep the original if no cropping, rotation or transcoding is required.
    const image =
      !selection &&
      Math.max(bmp.width, bmp.height) <= 3840 &&
      ['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)
        ? blob
        : await full.convertToBlob({ type: 'image/webp', quality: 0.94 })
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', await image.arrayBuffer())),
      (x) => x.toString(16).padStart(2, '0'),
    ).join('')
    const thumb =
      'data:image/webp;base64,' +
      (await encode(await small.convertToBlob({ type: 'image/webp', quality: 0.86 })))
    return {
      id: crypto.randomUUID(),
      blob: image,
      width: full.width,
      height: full.height,
      thumb,
      palette,
      hash,
    }
  } finally {
    bmp.close()
  }
}
export async function forAnalysis(blob: Blob, deep: boolean) {
  const bmp = await bitmap(blob)
  try {
    const longEdge = Math.max(bmp.width, bmp.height)
    const shortEdge = Math.max(1, Math.min(bmp.width, bmp.height))
    const max = deep ? (longEdge > 1920 && longEdge / shortEdge >= 1.55 ? 2400 : 1920) : 1280
    const c = draw(bmp, { x: 0, y: 0, w: bmp.width, h: bmp.height }, max)
    return encode(await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }))
  } finally {
    bmp.close()
  }
}

// Read the saved raster before creating a smaller JPEG for the model.
export async function measureFrame(blob: Blob) {
  const bmp = await bitmap(blob)
  try {
    const { width, height } = bmp
    const surface = new OffscreenCanvas(width, height)
    const ctx = surface.getContext('2d')!
    ctx.drawImage(bmp, 0, 0)
    const { measure } = await import('./measure.ts')
    return { width, height, ...measure(ctx.getImageData(0, 0, width, height).data, width, height) }
  } finally {
    bmp.close()
  }
}
