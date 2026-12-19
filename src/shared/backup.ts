import { isReport } from '../../bridge/contract.mjs'
import { snapshot, merge } from './db.ts'
import {
  clean,
  validUrl,
  sourceFor,
  lenses,
  maxShots,
  newItem,
  splitTags,
  type Shot,
  type Item,
  type Collection,
  type Analysis,
} from './model.ts'
import { encode, decode, prepare } from './image.ts'
export function download(content: Blob | string, name: string, type = 'text/markdown;charset=utf-8') {
  const href = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content)
  const a = document.createElement('a')
  a.download = name
  a.href = href
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}
export async function backup() {
  const { items, folders, shots } = await snapshot()
  const images = []
  for (const s of shots) images.push({ id: s.id, type: s.blob.type, data: await encode(s.blob) })
  const packed = items.map(({ cover: _, ...item }) => item)
  download(
    JSON.stringify({ format: 'design-lens/1', items: packed, folders, images }),
    'Design-Lens-' + new Date().toISOString().slice(0, 10) + '.json',
    'application/json',
  )
}
function assert(test: unknown): asserts test {
  if (!test) throw Error('备份格式或数据不完整，未导入任何内容。')
}
const uuid = (x: unknown) => typeof x === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x)
const date = (x: unknown) => (typeof x === 'number' && x > 0 && x <= Date.now() + 86_400_000 ? x : Date.now())
function parseReports(data: Analysis[]) {
  assert(Array.isArray(data) && data.length <= 15)
  return data.map((r) => {
    assert(
      isReport(r?.result) &&
        ['quick', 'deep'].includes(r.mode) &&
        lenses.includes(r.lens) &&
        Array.isArray(r.inputs),
    )
    return {
      mode: r.mode,
      lens: r.lens,
      created: date(r.created),
      result: r.result,
      project: clean(r.project, 1600),
      inputs: r.inputs.slice(0, 6).map((x) => clean(x)),
    }
  })
}
export async function restore(file: File) {
  if (file.size > 400 * 1024 * 1024) throw Error('备份超过单次导入的 400 MB 上限。')
  const data = await file
    .text()
    .then((s) => JSON.parse(s))
    .catch(() => null)
  assert(data?.format === 'design-lens/1' && [data.images, data.items, data.folders].every(Array.isArray))
  const shots: Shot[] = [],
    items: Item[] = [],
    folders: Collection[] = []
  const seen = new Set<string>()
  const check = (x: string) => {
    assert(uuid(x) && !seen.has(x))
    seen.add(x)
  }
  for (const f of data.folders) {
    check(f.id)
    assert(clean(f.name))
    folders.push({ name: clean(f.name, 36), created: date(f.created), id: f.id })
  }
  for (const s of data.images) {
    check(s.id)
    assert(typeof s.data === 'string' && s.data.length < 30_000_000)
    const shot = await prepare(decode(s.data, s.type))
    shots.push({ ...shot, id: s.id })
  }
  const byId = new Map(shots.map((s) => [s.id, s]))
  for (const it of data.items) {
    check(it.id)
    assert(
      Array.isArray(it.shots) &&
        it.shots.length >= 1 &&
        it.shots.length <= maxShots &&
        Array.isArray(it.tags) &&
        clean(it.title),
    )
    const selected: Shot[] = it.shots.map((key: string) => {
      const shot = byId.get(key)
      assert(shot)
      byId.delete(key)
      return shot
    })
    const url = validUrl(it.url)
    const item = newItem(
      { url, title: clean(it.title), author: clean(it.author, 80), source: sourceFor(url) },
      selected,
    )
    items.push({
      ...item,
      id: it.id,
      created: date(it.created),
      reports: parseReports(it.reports),
      folder: folders.find((f) => f.id === it.folder)?.id || '',
      tags: splitTags(it.tags.join(',')),
      note: clean(it.note, 2000),
      favorite: it.favorite === true,
    })
  }
  assert(!byId.size)
  return merge({ items, folders, shots })
}
