import { add, attach, recentTarget } from '../shared/db.ts'
import { prepare, imageData, mimeTypes } from '../shared/image.ts'
import {
  byteLimit,
  clean,
  maxShots,
  newItem,
  readable,
  site,
  sourceFor,
  validUrl,
  type Message,
  type Reply,
  type Site,
  type Details,
} from '../shared/model.ts'
import { assetUrl } from '../shared/sites.ts'
const libraryUrl = chrome.runtime.getURL('library.html')
// A full-page screenshot awaiting a crop only lives long enough for the
// extension page to claim it. Neither IndexedDB nor chrome.storage sees it.
const pending = new Map<string, { details: Details; screenshot: string }>()
async function open(hash = '') {
  const available = await chrome.tabs.query({ url: libraryUrl + '*' })
  const existing = available.find((t) => !t.url?.includes('#crop/'))
  if (existing?.id) {
    await chrome.tabs.update(existing.id, { active: true, ...(hash ? { url: libraryUrl + hash } : {}) })
    await chrome.windows.update(existing.windowId, { focused: true })
  } else await chrome.tabs.create({ url: libraryUrl + hash })
}
async function readImageResponse(url: string) {
  const res = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  })
  const mime = res.headers.get('Content-Type')?.split(';')[0].toLowerCase() || ''
  if (!res.ok || !mimeTypes.includes(mime) || !res.body) throw Error('无法读取原图，请使用框选收藏。')
  const reader = res.body.getReader(),
    chunks: BlobPart[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > byteLimit) {
      await reader.cancel()
      throw Error('原图过大，请框选收藏。')
    }
    chunks.push(value as Uint8Array<ArrayBuffer>)
  }
  return new Blob(chunks, { type: mime })
}
async function fetchImage(website: Site, src: string) {
  const url = assetUrl(website, src)
  if (!url) throw Error('这张作品需要通过工具栏框选收藏。')
  return readImageResponse(url)
}
async function save(m: Extract<Message, { action: 'save' }>, sender: chrome.runtime.MessageSender) {
  const base = validUrl(sender.url),
    website = site(base)
  if (!website || sender.frameId !== 0 || sender.tab?.id === undefined) throw Error('请从作品页面收藏。')
  const url = site(m.url) === website ? validUrl(m.url) : base
  let blob: Blob
  if (m.image) blob = imageData(m.image)
  else if (m.src.startsWith('data:image/')) blob = imageData(m.src)
  else blob = await fetchImage(website, m.src)
  const s = await prepare(blob)
  if (Math.min(s.width, s.height) < 40) throw Error('图片还没加载完，请稍后再试。')
  if (m.appendRecent) {
    const [target] = await recentTarget(1)
    if (!target) throw Error('没有可追加的作品（需有少于 ' + maxShots + ' 张画面的收藏）。')
    await attach(target.id, [s])
    return { id: target.id, appended: true, title: target.title, count: target.count + 1 }
  }
  return add(
    newItem({ url, title: clean(m.title) || website + ' 作品', source: website, author: clean(m.author, 80) }, [
      s,
    ]),
    [s],
  )
}
export async function capture(tabId: number, windowId: number, intent: 'area' | 'whole') {
  const current = async () => {
    const [t] = await chrome.tabs.query({ active: true, windowId })
    if (!t || t.id !== tabId || !validUrl(t.url)) throw Error('请切回原来的普通网页后重试。')
    return t
  }
  const tab = await current()
  const screenshot = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' }).catch(() => {
    throw Error('此页无法截图，请从普通网页打开插件后重试。')
  })
  if ((await current()).url !== tab.url) throw Error('网页已切换，请再次截图。')
  const url = validUrl(tab.url),
    source = sourceFor(url)
  const details = { title: clean(tab.title) || source, url, source, author: '' }
  if (intent === 'whole') {
    const s = await prepare(imageData(screenshot))
    return add(newItem(details, [s]), [s])
  }
  const id = crypto.randomUUID()
  pending.set(id, { details, screenshot })
  setTimeout(() => pending.delete(id), 30_000)
  // Use a separate page so an open analysis is never interrupted.
  await chrome.tabs.create({ url: libraryUrl + '#crop/' + id })
  return { id }
}
async function handle(m: Message, sender: chrome.runtime.MessageSender): Promise<Reply> {
  if (sender.id !== chrome.runtime.id) throw Error('来源无效。')
  if (m.action === 'claim' && sender.url?.split('#')[0] === libraryUrl) {
    const stage = pending.get(m.id)
    pending.delete(m.id)
    return { ok: !!stage, stage }
  }
  if (m.action === 'recent' && sender.url?.split('#')[0] === libraryUrl) {
    return { ok: true, recent: await recentTarget() }
  }
  if (m.action === 'save') return { ok: true, ...(await save(m, sender)) }
  if (m.action === 'open' && (!m.id || /^[a-f0-9-]{36}$/.test(m.id))) {
    await open(m.id ? '#item/' + m.id : '')
    return { ok: true }
  }
  if (sender.url === chrome.runtime.getURL('popup.html') && m.action === 'capture')
    return { ok: true, ...(await capture(m.tabId, m.windowId, m.intent)) }
  throw Error('请从插件打开。')
}
chrome.runtime.onMessage.addListener((m: Message, sender, reply) => {
  handle(m, sender).then(reply, (e) => reply({ ok: false, error: readable(e) }))
  return true
})
chrome.commands.onCommand.addListener(async (name, tab) => {
  try {
    if (name === 'library') await open()
    if (name === 'capture' && tab?.id) await capture(tab.id, tab.windowId, 'area')
  } catch {
    await open('#capture-error')
  }
})
function registerMenus() {
  if (!chrome.contextMenus) return
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'design-lens-image',
      title: 'Design Lens：收藏这张图片',
      contexts: ['image'],
    })
    chrome.contextMenus.create({
      id: 'design-lens-area',
      title: 'Design Lens：框选当前画面',
      contexts: ['page', 'image'],
    })
    chrome.contextMenus.create({
      id: 'design-lens-whole',
      title: 'Design Lens：收藏当前画面',
      contexts: ['page'],
    })
  })
}
chrome.contextMenus?.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return
  if (info.menuItemId === 'design-lens-image' && info.srcUrl) {
    try {
      const pageUrl = validUrl(tab.url)
      const website = site(pageUrl)
      let blob: Blob
      if (info.srcUrl.startsWith('data:image/')) blob = imageData(info.srcUrl)
      else if (website) blob = await fetchImage(website, info.srcUrl)
      else {
        const imgUrl = validUrl(info.srcUrl)
        if (!imgUrl) throw Error('不支持的图片地址。')
        blob = await readImageResponse(imgUrl)
      }
      const s = await prepare(blob)
      if (Math.min(s.width, s.height) < 40) throw Error('图片过小。')
      const source = website || sourceFor(pageUrl)
      const saved = await add(
        newItem({ url: pageUrl, title: clean(tab.title) || source + ' 图片', source, author: '' }, [s]),
        [s],
      )
      await open('#item/' + saved.id)
      return
    } catch {
      try {
        await capture(tab.id, tab.windowId, 'area')
      } catch {
        await open('#capture-error')
      }
      return
    }
  }
  if (info.menuItemId === 'design-lens-area' || info.menuItemId === 'design-lens-whole') {
    try {
      const intent = info.menuItemId === 'design-lens-whole' ? 'whole' : 'area'
      const res = await capture(tab.id, tab.windowId, intent)
      if (intent === 'whole' && res.id) await open('#item/' + res.id)
    } catch {
      await open('#capture-error')
    }
  }
})
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  registerMenus()
  if (reason === 'install') await open()
})
chrome.runtime.onStartup?.addListener(() => {
  registerMenus()
})
