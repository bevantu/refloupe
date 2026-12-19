import { clean, maxShots, type Library, type Item, type Collection, type Shot, type Analysis } from './model.ts'
const channel = new BroadcastChannel('design-lens-db-v1')
const local = new EventTarget()
type Store = 'items' | 'folders' | 'shots'
let opening: Promise<IDBDatabase> | undefined
function db() {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('design-lens', 1)
    req.onupgradeneeded = () => {
      for (const name of ['items', 'folders', 'shots']) req.result.createObjectStore(name, { keyPath: 'id' })
    }
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close()
        opening = undefined
      }
      resolve(req.result)
    }
    req.onerror = () => {
      opening = undefined
      reject(req.error)
    }
  }))
}
const result = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
async function transaction<T>(
  names: Store[],
  fn: (get: (name: Store) => IDBObjectStore) => Promise<T>,
  write = true,
) {
  const tx = (await db()).transaction(names, write ? 'readwrite' : 'readonly')
  const done = new Promise<void>((res, rej) => {
    tx.oncomplete = () => res()
    tx.onabort = () => rej(tx.error ?? Error('保存被中断。'))
  })
  try {
    const value = await fn((name) => tx.objectStore(name))
    await done
    if (write) {
      channel.postMessage('change')
      local.dispatchEvent(new Event('change'))
    }
    return value
  } catch (e) {
    try {
      tx.abort()
    } catch {
      /* Transaction already settled */
    }
    await done.catch(() => {})
    throw e
  }
}
export function subscribe(cb: () => void) {
  local.addEventListener('change', cb)
  channel.addEventListener('message', cb)
  return () => {
    local.removeEventListener('change', cb)
    channel.removeEventListener('message', cb)
  }
}
export const collectionCount = () => transaction(['items'], (g) => result(g('items').count()), false)
export function library(): Promise<Library> {
  return transaction(
    ['items', 'folders'],
    async (g) => ({ items: await result(g('items').getAll()), folders: await result(g('folders').getAll()) }),
    false,
  )
}
export const shot = (id: string): Promise<Shot> =>
  transaction(
    ['shots'],
    async (g) => {
      const s = await result(g('shots').get(id))
      if (!s) throw Error('这张图片已被移除。')
      return s
    },
    false,
  )
export async function add(item: Item, shots: Shot[], dedup = true) {
  return transaction(['items', 'shots', 'folders'], async (g) => {
    if (dedup) {
      const all: Item[] = await result(g('items').getAll())
      const existing = all.find(
        (prev) =>
          prev.url === item.url &&
          prev.cover.hash === item.cover.hash &&
          prev.shots.length === item.shots.length,
      )
      if (existing) return { id: existing.id, duplicate: true }
    }
    if (item.folder && !(await result(g('folders').get(item.folder)))) item.folder = ''
    for (const s of shots) g('shots').add(s)
    g('items').add(item)
    return { id: item.id, duplicate: false }
  })
}
type Edits = Partial<Pick<Item, 'title' | 'author' | 'favorite' | 'tags' | 'folder' | 'note'>>
function update(
  id: string,
  change: (item: Item, get: (name: Store) => IDBObjectStore) => void | Promise<void>,
) {
  return transaction(['items', 'shots', 'folders'], async (g) => {
    const item: Item | undefined = await result(g('items').get(id))
    if (!item) throw Error('作品已经移除。')
    await change(item, g)
    g('items').put(item)
  })
}
export const edit = (id: string, fields: Edits) =>
  update(id, async (item, g) => {
    if (fields.folder && !(await result(g('folders').get(fields.folder))))
      throw Error('文件夹已被移除，请重新选择。')
    Object.assign(item, fields)
  })
export const attach = (id: string, shots: Shot[]) =>
  update(id, (item, g) => {
    if (item.shots.length + shots.length > maxShots) throw Error('一件作品最多保存 6 张图。')
    for (const s of shots) {
      g('shots').add(s)
      item.shots.push(s.id)
    }
  })
export const detach = (id: string, shotId: string) =>
  update(id, (item, g) => {
    if (!item.shots.includes(shotId) || item.cover.id === shotId) throw Error('不能移除封面。')
    g('shots').delete(shotId)
    item.shots = item.shots.filter((x) => x !== shotId)
  })
export const saveAnalysis = (id: string, analysis: Analysis) =>
  update(id, (item) => {
    item.reports = [analysis, ...item.reports].slice(0, 15)
  })
export const remove = (id: string) =>
  transaction(['items', 'shots'], async (g) => {
    const item: Item | undefined = await result(g('items').get(id))
    if (item) for (const frame of item.shots) g('shots').delete(frame)
    g('items').delete(id)
  })
export const saveFolder = (name: string, current?: Collection) =>
  transaction(['folders'], async (g) => {
    const title = clean(name, 36)
    if (!title) throw Error('请输入文件夹名称。')
    const folders: Collection[] = await result(g('folders').getAll())
    if (folders.some((x) => x.id !== current?.id && x.name === title)) throw Error('已有同名文件夹。')
    const folder = {
      id: current?.id || crypto.randomUUID(),
      created: current?.created || Date.now(),
      name: title,
    }
    g('folders').put(folder)
    return folder
  })
export const deleteFolder = (id: string) =>
  transaction(['folders', 'items'], async (g) => {
    const items: Item[] = await result(g('items').getAll())
    for (const item of items) if (item.folder === id) g('items').put({ ...item, folder: '' })
    g('folders').delete(id)
  })
export const snapshot = () =>
  transaction(
    ['items', 'shots', 'folders'],
    async (g) => ({
      items: await result<Item[]>(g('items').getAll()),
      folders: await result<Collection[]>(g('folders').getAll()),
      shots: await result<Shot[]>(g('shots').getAll()),
    }),
    false,
  )
export const merge = (data: Library & { shots: Shot[] }) =>
  transaction(['items', 'shots', 'folders'], async (g) => {
    const keys = new Set(await result(g('items').getAllKeys()))
    const folderIds = new Set(await result(g('folders').getAllKeys()))
    const images = new Map(data.shots.map((s) => [s.id, s]))
    let count = 0
    for (const folder of data.folders) if (!folderIds.has(folder.id)) g('folders').add(folder)
    for (const item of data.items) {
      if (keys.has(item.id)) continue
      for (const key of item.shots) g('shots').add(images.get(key))
      g('items').add(item)
      count++
    }
    return count
  })
