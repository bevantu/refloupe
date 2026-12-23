import { engineOf } from '../../bridge/models.mjs'
import { isReport, validMeasures } from '../../bridge/contract.mjs'
import { snapshot, merge } from './db.ts'
import {
  clean,
  validUrl,
  sourceFor,
  lenses,
  maxShots,
  newItem,
  splitTags,
  type Adaptation,
  type Shot,
  type Item,
  type Collection,
  type Analysis,
} from './model.ts'
import { decode, prepare } from './image.ts'
import { createArchive, readArchive } from './archive.ts'
import { masteredKey } from './words.ts'
export function download(content: Blob | string, name: string, type = 'text/markdown;charset=utf-8') {
  const href = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content)
  const a = document.createElement('a')
  a.download = name
  a.href = href
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 10000)
}
async function readMastered() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get(masteredKey)
      if (Array.isArray(res[masteredKey]))
        return res[masteredKey].filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    }
  } catch {}
  return [] as string[]
}
export async function backup() {
  const { items, folders, shots } = await snapshot()
  const used = new Set(items.flatMap((it) => [...it.shots, ...it.reports.flatMap((r) => r.frameIds ?? [])]))
  const packed = items.map(({ cover: _, ...item }) => item)
  const mastered = await readMastered()
  const { file, extension } = await createArchive({
    items: packed,
    folders,
    shots: shots.filter((s) => used.has(s.id)),
    mastered,
  })
  download(file, 'Design-Lens-' + new Date().toISOString().slice(0, 10) + extension)
}
function assert(test: unknown): asserts test {
  if (!test) throw Error('备份格式或数据不完整，未导入任何内容。')
}
const uuid = (x: unknown) => typeof x === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x)
const date = (x: unknown) => (typeof x === 'number' && x > 0 && x <= Date.now() + 86_400_000 ? x : Date.now())
function parseAdaptations(raw: unknown): Adaptation[] | undefined {
  if (raw === undefined) return undefined
  assert(Array.isArray(raw) && raw.length <= 10)
  return raw.map((a) => {
    assert(
      a &&
        typeof a === 'object' &&
        typeof a.project === 'string' &&
        a.project.trim() &&
        typeof a.application === 'string' &&
        a.application.trim(),
    )
    return {
      project: clean(a.project, 1600),
      application: clean(a.application, 24000),
      created: date(a.created),
      ...(a.engine ? { engine: engineOf(a.engine) } : {}),
    }
  })
}
function parseReports(data: Analysis[]) {
  assert(Array.isArray(data) && data.length <= 15)
  return data.map((r) => {
    assert(
      isReport(r?.result) &&
        ['quick', 'deep'].includes(r.mode) &&
        lenses.includes(r.lens) &&
        Array.isArray(r.inputs) &&
        r.inputs.length <= maxShots &&
        (r.measures === undefined || validMeasures(r.measures, r.inputs.length)) &&
        (r.frameIds === undefined ||
          (Array.isArray(r.frameIds) && r.frameIds.length === r.inputs.length && r.frameIds.every(uuid))),
    )
    const adaptations = parseAdaptations(r.adaptations)
    return {
      engine: r.engine ? engineOf(r.engine) : undefined,
      mode: r.mode,
      lens: r.lens,
      ...(r.combine === true ? { combine: true } : {}),
      ...(r.precise === true ? { precise: true } : {}),
      created: date(r.created),
      result: r.result,
      project: clean(r.project, 1600),
      inputs: r.inputs.map((x) => clean(x, 210)),
      frameIds: r.frameIds,
      measures: r.measures,
      ...(adaptations ? { adaptations } : {}),
    }
  })
}
export async function restore(file: File) {
  const data = await readArchive(file)
  assert([data.images, data.items, data.folders].every(Array.isArray))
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
    assert(s.blob instanceof Blob || (typeof s.data === 'string' && s.data.length < 30_000_000))
    const shot = await prepare(s.blob instanceof Blob ? s.blob : decode(s.data, s.type))
    if (Number.isSafeInteger(s.timeMs) && s.timeMs >= 0) shot.timeMs = s.timeMs
    shots.push({ ...shot, id: s.id })
  }
  const byId = new Map(shots.map((s) => [s.id, s]))
  const used = new Set<string>()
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
      used.add(key)
      return shot
    })
    const reports = parseReports(it.reports)
    for (const r of reports) {
      for (const fid of r.frameIds ?? []) if (byId.has(fid)) used.add(fid)
    }
    const url = validUrl(it.url)
    const item = newItem(
      { url, title: clean(it.title), author: clean(it.author, 80), source: sourceFor(url) },
      selected,
    )
    const example = ['orbit', 'ridge', 'studio'].includes(it.example) && !url ? it.example : undefined
    items.push({
      ...item,
      example,
      source: example ? '练习作品' : item.source,
      id: it.id,
      created: date(it.created),
      reports,
      folder: folders.find((f) => f.id === it.folder)?.id || '',
      tags: splitTags(it.tags.join(',')),
      note: clean(it.note, 2000),
      favorite: it.favorite === true,
    })
  }
  assert(used.size === byId.size)
  const importedMastered = Array.isArray(data.mastered)
    ? data.mastered.filter(
        (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= 120,
      )
    : []
  const count = await merge({ items, folders, shots })
  if (importedMastered.length && typeof chrome !== 'undefined' && chrome.storage?.local) {
    const existing = await readMastered()
    const merged = [...new Set([...existing, ...importedMastered])]
    await chrome.storage.local.set({ [masteredKey]: merged }).catch(() => {})
  }
  return count
}
