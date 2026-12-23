import { keyOfTerm } from '../../bridge/contract.mjs'
import type { Item, Layer, Spot } from './model.ts'

export type Example = {
  item: Item
  text: string
  spot?: Spot
  frameId?: string
  reportCreated: number
  techniqueIndex?: number
}
export type Entry = {
  key: string
  term: string
  layer: Layer | '其他'
  meaning: string
  examples: Example[]
}
export const keyOf = keyOfTerm
// Collect the words across all reports of each work (newest first). One example per work, most frequent first.
export function glossary(items: Item[]): Entry[] {
  const words = new Map<string, Entry>()
  for (const item of items) {
    const seen = new Set<string>()
    for (const analysis of item.reports) {
      const r = analysis?.result
      if (!r) continue
      const techniqueSpots = new Map<string, { spot?: Spot; index: number }>()
      r.techniques.forEach((t, idx) => {
        const k = keyOfTerm(t.term)
        if (k && !techniqueSpots.has(k)) techniqueSpots.set(k, { spot: t.spot, index: idx })
      })
      const add = (
        term: string,
        layer: Entry['layer'],
        meaning: string,
        text: string,
        spot?: Spot,
        techniqueIndex?: number,
      ) => {
        const key = keyOfTerm(term)
        if (!key) return
        const entry = words.get(key) || { key, term: term.trim(), layer, meaning: '', examples: [] }
        if (entry.layer === '其他' && layer !== '其他') entry.layer = layer
        if (!entry.meaning && meaning) entry.meaning = meaning
        words.set(key, entry)
        const frameId = spot ? analysis.frameIds?.[spot.image - 1] : undefined
        if (seen.has(key)) {
          const own = entry.examples.find((e) => e.item.id === item.id)
          if (own) {
            if (!own.spot && spot) {
              own.spot = spot
              own.frameId = frameId
              own.reportCreated = analysis.created
              own.techniqueIndex = techniqueIndex
            } else if (own.techniqueIndex === undefined && techniqueIndex !== undefined) {
              own.techniqueIndex = techniqueIndex
              own.reportCreated = analysis.created
            }
          }
          return
        }
        seen.add(key)
        entry.examples.push({
          item,
          text,
          spot,
          frameId,
          reportCreated: analysis.created,
          techniqueIndex,
        })
      }
      for (const v of r.vocabulary || []) {
        const match = techniqueSpots.get(keyOfTerm(v.term))
        add(v.term, v.layer, v.meaning, v.example, match?.spot, match?.index)
      }
      r.techniques.forEach((t, idx) => add(t.term, '手法', t.meaning, t.evidence, t.spot, idx))
    }
  }
  return [...words.values()].sort(
    (a, b) => b.examples.length - a.examples.length || a.term.localeCompare(b.term, 'zh-CN'),
  )
}
export const masteredKey = 'masteredWords'
