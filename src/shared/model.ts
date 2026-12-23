export const sources = {
  'dribbble.com': 'Dribbble',
  'behance.net': 'Behance',
  'layers.to': 'Layers',
  'awwwards.com': 'Awwwards',
  'mobbin.com': 'Mobbin',
} as const
export const sourceNames = Object.values(sources)
export type Site = (typeof sourceNames)[number]
export const lenses = ['综合', '美术指导', 'UI 设计', 'UX 体验', '动效设计', '商业产品'] as const
export type Lens = (typeof lenses)[number]
export type Mode = 'quick' | 'deep'
// precise: also send the local measurements to the model. Off by default.
export type Params = { mode: Mode; lens: Lens; project: string; precise?: boolean }
// x and y are the centre. w and h, when present, describe a box. All values are percentages.
export type Spot = { image: number; x: number; y: number; w?: number; h?: number }
export type Layer = '风格' | '手法' | '原则'
export type Word = { term: string; layer: Layer; meaning: string; example: string }
export type DetailKey = 'color' | 'type' | 'layout' | 'shape' | 'interaction'
export type Technique = {
  term: string
  meaning: string
  evidence: string
  spot?: Spot
  extraSpots?: Spot[]
  why?: string
  without?: string
  when?: string
}
export type FrameMeasurements = import('./measure.ts').Measurement & { width: number; height: number }
export type Axis =
  | 'art'
  | 'shape'
  | 'space'
  | 'type'
  | 'color'
  | 'surface'
  | 'component'
  | 'graphic'
  | 'interaction'
  | 'consistency'
export type Facet = { observed: string; estimate: string; rule: string }
export type Report = {
  // Version 3, a teaching report
  looksLike?: string
  moods?: string[]
  vocabulary?: Word[]
  details?: Record<DetailKey, string>
  avoid?: string[]
  prompts?: { image: string; ui: string; spec?: string }
  practice?: string
  // Version 2, ten measured dimensions
  language?: Record<Axis, Facet>
  boundaries?: string[]
  application?: string
  summary: string
  direction: string
  layout: string
  aesthetics: string
  ux: string
  techniques: Technique[]
  steps: string[]
  keywords: string[]
  prompt: string
  caution: string
}
export type Adaptation = {
  project: string
  application: string
  created: number
  engine?: import('../../bridge/models.mjs').Engine
}
export type Comparison = {
  verdict: string
  matched: string[]
  drifts: { issue: string; why: string; fix: string }[]
  fixPrompt: string
}
export type Analysis = Params & {
  combine?: boolean
  engine?: import('../../bridge/models.mjs').Engine
  result: Report
  created: number
  inputs: string[]
  frameIds?: string[]
  measures?: FrameMeasurements[]
  adaptations?: Adaptation[]
}
export type Shot = {
  id: string
  blob: Blob
  width: number
  height: number
  palette: string[]
  thumb: string
  hash: string
  timeMs?: number
}
export type Cover = Omit<Shot, 'blob'>
export type Item = {
  id: string
  title: string
  author: string
  url: string
  source: string
  created: number
  cover: Cover
  shots: string[]
  tags: string[]
  folder: string
  favorite: boolean
  note: string
  reports: Analysis[]
  example?: string
}
export type Details = Pick<Item, 'title' | 'author' | 'url' | 'source'>
export type Collection = { id: string; name: string; created: number }
export type Stage = { id: string; image: Blob; details: Details; created: number }
export type Library = { items: Item[]; folders: Collection[] }
export type Intent = 'area' | 'whole' | 'library'
export type RecentTarget = { id: string; title: string; count: number }
export type Message =
  | {
      action: 'save'
      title: string
      author: string
      url: string
      src: string
      image?: string
      appendRecent?: boolean
    }
  | { action: 'capture'; tabId: number; windowId: number; intent: 'area' | 'whole' }
  | { action: 'open'; id?: string }
  | { action: 'claim'; id: string }
  | { action: 'recent' }
export type Reply = {
  ok: boolean
  id?: string
  duplicate?: boolean
  appended?: boolean
  title?: string
  count?: number
  recent?: RecentTarget[]
  error?: string
  stage?: { details: Details; screenshot: string }
}
export type Notice = (message: string) => void
export const maxShots = 6
export const byteLimit = 20 * 1024 * 1024
export const clean = (value: unknown, limit = 180) =>
  typeof value === 'string'
    ? value
        .trim()
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
        .slice(0, limit)
    : ''
export function validUrl(raw: unknown) {
  try {
    if (typeof raw !== 'string' || raw.length > 4096) return ''
    const url = new URL(raw)
    if (!['http:', 'https:'].includes(url.protocol) || url.password || url.username) return ''
    for (const k of [...url.searchParams.keys()])
      if (/^(utm_|igshid|gclid|fbclid|access_token|token$|auth$|code$|session|signature|x-amz-)/i.test(k))
        url.searchParams.delete(k)
    if (
      /(?:^#|[?&#])(?:access_token|id_token|refresh_token|authorization|token|auth|code|session|signature)=/i.test(
        url.hash,
      )
    )
      url.hash = ''
    return url.href
  } catch {
    return ''
  }
}
export function site(raw: string): Site | undefined {
  try {
    const { hostname, protocol } = new URL(raw)
    if (protocol !== 'https:') return
    return Object.entries(sources).find(([host]) => hostname === host || hostname.endsWith('.' + host))?.[1]
  } catch {
    return
  }
}
export function sourceFor(raw: string) {
  const url = validUrl(raw)
  return site(url) || (url ? new URL(url).hostname.replace(/^www\./, '') : '本地图片')
}
export function splitTags(src: string) {
  return [
    ...new Set(
      src
        .split(/[,，、\n#]/)
        .map((x) => clean(x, 26))
        .filter(Boolean),
    ),
  ].slice(0, 20)
}
export function readable(e: unknown) {
  if (e instanceof Error) {
    if (e.name === 'QuotaExceededError') return '本机空间不足，请先备份并释放空间。'
    if (e.message.includes('Extension context invalidated')) return '插件已更新，请刷新网页后再试。'
    return e.message
  }
  return '操作未完成，请稍后再试。'
}
export function newItem(details: Details, shots: Shot[], folder = ''): Item {
  if (!shots.length || shots.length > maxShots) throw Error('每件作品需有 1 至 6 张图片。')
  const { blob: _, ...cover } = shots[0]
  return {
    ...details,
    id: crypto.randomUUID(),
    created: Date.now(),
    cover,
    shots: shots.map((x) => x.id),
    tags: [],
    folder,
    note: '',
    reports: [],
    favorite: false,
  }
}
