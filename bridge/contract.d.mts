import type {
  Adaptation,
  Axis,
  Comparison,
  DetailKey,
  Layer,
  Report,
  FrameMeasurements,
} from '../src/shared/model.ts'
import type { MeasuredBox } from '../src/shared/measure.ts'
export function keyOfTerm(s: string): string
export function isReport(x: unknown): x is Report
export function isLesson(x: Report): boolean
export function validMeasures(x: unknown, amount: number): x is FrameMeasurements[]
export function ratioOf(box: MeasuredBox): number | null
export const dimensions: Record<Axis, string>
export const layers: Layer[]
export const layerHints: Record<Layer, string>
export const detailNames: Record<DetailKey, string>
export const rubric: string
export const adapt: string
export const adaptSchema: object
export const compareSchema: object
export function stylePrompt(report: Report): string
export function uiPrompt(report: Report): string
export function imagePrompt(report: Report): string
export function specPrompt(report: Report): string
export function projectPrompt(report: Report, project: string): string
export function adaptBrief(input: { project: string; context: Record<string, unknown> }): string
export function compileAdaptation(raw: unknown): Adaptation
export function compareBrief(input: { context: Record<string, unknown>; project?: string }): string
export function compileComparison(raw: unknown): Comparison
