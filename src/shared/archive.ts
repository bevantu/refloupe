import { byteLimit, type Item, type Collection, type Shot } from './model.ts'
import { encode, mimeTypes } from './image.ts'

type Packed = { items: Omit<Item, 'cover'>[]; folders: Collection[]; shots: Shot[]; mastered?: string[] }
const magic = 'REFLOUPE-2\n'
const legacyMagic = 'DLENS-2\n'
const maxHeader = 96 * 1024 * 1024
const bad = () => Error('备份格式或数据不完整，未导入任何内容。')

// Small libraries stay easy to read. In a large library, append Blobs directly
// to one file so that all image bytes never need to fit into one JS string.
export async function createArchive({ items, folders, shots, mastered }: Packed, threshold = 32 * 1024 * 1024) {
  const extra = mastered?.length ? { mastered } : {}
  if (shots.reduce((n, s) => n + s.blob.size, 0) < threshold) {
    const images = []
    for (const s of shots)
      images.push({ id: s.id, type: s.blob.type, timeMs: s.timeMs, data: await encode(s.blob) })
    const file = new Blob([JSON.stringify({ format: 'refloupe/1', items, folders, images, ...extra })], {
      type: 'application/json',
    })
    if (file.size <= maxHeader) return { file, extension: '.json' }
  }
  const images = shots.map((s) => ({ id: s.id, type: s.blob.type, timeMs: s.timeMs, size: s.blob.size }))
  const header = new TextEncoder().encode(
    JSON.stringify({ format: 'refloupe/2', items, folders, images, ...extra }),
  )
  if (header.byteLength > maxHeader) throw Error('报告和备注过多，请先分别导出部分报告。')
  const length = new DataView(new ArrayBuffer(4))
  length.setUint32(0, header.byteLength, true)
  const file = new Blob([magic, length.buffer, header, ...shots.map((s) => s.blob)], {
    type: 'application/octet-stream',
  })
  return { file, extension: '.refloupe' }
}

export async function readArchive(file: Blob) {
  let headerMagic = ''
  if ((await file.slice(0, magic.length).text()) === magic) headerMagic = magic
  else if ((await file.slice(0, legacyMagic.length).text()) === legacyMagic) headerMagic = legacyMagic
  if (!headerMagic) {
    if (file.size > 400 * 1024 * 1024) throw Error('旧版 JSON 备份超过单次导入的 400 MB 上限。')
    const result = await file
      .text()
      .then((t) => JSON.parse(t))
      .catch(() => null)
    if (result?.format !== 'refloupe/1' && result?.format !== 'design-lens/1') throw bad()
    return result
  }
  const begin = headerMagic.length + 4
  if (file.size < begin) throw bad()
  const length = new DataView(await file.slice(headerMagic.length, begin).arrayBuffer()).getUint32(0, true)
  let next = begin + length
  if (length > maxHeader || next > file.size) throw bad()
  const meta = await file
    .slice(begin, next)
    .text()
    .then((t) => JSON.parse(t))
    .catch(() => null)
  if ((meta?.format !== 'refloupe/2' && meta?.format !== 'design-lens/2') || !Array.isArray(meta.images))
    throw bad()
  for (const img of meta.images) {
    if (
      !Number.isInteger(img?.size) ||
      img.size < 1 ||
      img.size > byteLimit ||
      !mimeTypes.includes(img.type) ||
      next + img.size > file.size
    )
      throw bad()
    img.blob = file.slice(next, next + img.size, img.type)
    next += img.size
  }
  if (next !== file.size) throw bad()
  return meta
}
