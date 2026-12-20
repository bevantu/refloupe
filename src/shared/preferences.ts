import {
  catalogOf,
  choiceOf,
  connection,
  verifySelection,
  type Catalog,
  type Connection,
  type Preferences,
  type Provider,
  type Route,
} from '../../bridge/models.mjs'
import type { Mode } from './model.ts'
import { request, status } from './analysis.ts'

export const blank = (): Preferences => ({ catalogs: {} })
export function activeRoute(prefs: Preferences, mode: Mode): Route | undefined {
  const choice = prefs[mode]
  if (!choice) return
  const cat = prefs.catalogs[choice.provider]
  if (!cat) return
  try {
    return verifySelection(cat, choice)
  } catch {
    return
  }
}
export function addService(prefs: Preferences, cat: Catalog) {
  const next = { ...prefs, catalogs: { ...prefs.catalogs, [cat.provider]: cat } }
  for (const mode of ['quick', 'deep'] as const) {
    const choice = prefs[mode]
    if (!choice) next[mode] = choiceOf(cat, mode)
    // Never silently switch accounts or replace a selected model on refresh.
    else if (choice.provider === cat.provider && prefs.catalogs[cat.provider]?.baseUrl !== cat.baseUrl)
      delete next[mode]
  }
  return next
}
export async function connect(source: Connection, key?: string, signal?: AbortSignal) {
  const route = connection(source)
  await status(signal)
  const result = await request({ type: 'connect', route, ...(key ? { key } : {}) }, signal)
  if (result.catalog?.provider !== route.provider) throw Error('模型列表未返回，请检查分析助手版本。')
  return catalogOf(route, result.catalog)
}
export async function disconnect(prefs: Preferences, provider: Provider, erase: boolean) {
  const catalog = prefs.catalogs[provider]
  if (!catalog) return prefs
  if (erase) {
    await status()
    await request({ type: 'forget', route: connection(catalog) })
  }
  const next = { ...prefs, catalogs: { ...prefs.catalogs } }
  delete next.catalogs[provider]
  for (const mode of ['quick', 'deep'] as const) if (next[mode]?.provider === provider) delete next[mode]
  return next
}
export async function persist(prefs: Preferences) {
  await chrome.storage.local.set({ modelPreferences: prefs, linked: !!Object.keys(prefs.catalogs).length })
}
export async function loadPreferences() {
  const storage = await chrome.storage.local.get(['linked', 'modelPreferences'])
  if (storage.modelPreferences) return storage.modelPreferences as Preferences
  if (storage.linked === true) {
    // Migrate an existing subscription once, without sending any artwork.
    const catalog = await connect({ provider: 'codex' })
    const current = await chrome.storage.local.get('modelPreferences')
    if (current.modelPreferences) return current.modelPreferences as Preferences
    const prefs = addService(blank(), catalog)
    await persist(prefs)
    return prefs
  }
  return blank()
}
