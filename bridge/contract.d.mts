import type { Axis, Report, FrameMeasurements } from '../src/shared/model.ts'
import type { MeasuredBox } from '../src/shared/measure.ts'
export function isReport(x: unknown): x is Report
export function validMeasures(x: unknown, amount: number): x is FrameMeasurements[]
export function ratioOf(box: MeasuredBox): number | null
export const dimensions: Record<Axis, string>
export const rubric: string
export function stylePrompt(report: Report): string
export function projectPrompt(report: Report, project: string): string
