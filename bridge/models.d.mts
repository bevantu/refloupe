export const providers: { codex: string; openai: string; gemini: string; deepseek: string; custom: string }
export type Provider = keyof typeof providers
export const effortNames: Record<string, string>
export type Connection = { provider: Provider; baseUrl?: string; anonymous?: boolean; manual?: string }
export type ModelOption = {
  id: string
  label: string
  vision: boolean | null
  efforts: string[]
  recommended?: boolean
}
export type Catalog = Connection & { plan: string; models: ModelOption[] }
export type Engine = { provider: Provider; model: string; effort: string; actualModel?: string }
export type Choice = Engine & { confirmVision?: boolean }
export type Route = Connection & Choice
export type Preferences = { catalogs: Partial<Record<Provider, Catalog>>; quick?: Choice; deep?: Choice }
export function endpoint(value: string): string
export function connection(value: unknown): Connection
export function modelId(id: unknown): boolean
export function catalogOf(source: Connection, data: unknown): Catalog
export function choiceOf(
  catalog: Catalog,
  mode: 'quick' | 'deep',
  id?: string,
  preferred?: string,
): Choice | undefined
export function engineOf(value: unknown): Engine
export function verifySelection(catalog: Catalog, choice: Choice): Route
export function describeEngine(info: Engine): string
