import { isReport } from '../../bridge/contract.mjs'
import type { Item, Analysis, Params, Report } from './model.ts'
import { forAnalysis } from './image.ts'
import { shot } from './db.ts'

const host = 'studio.designlens.codex'
type Response = { ok: boolean; provider?: string; report?: Report; error?: string }
export function request(payload: object, signal?: AbortSignal) {
  return new Promise<Response>((resolve, reject) => {
    if (signal?.aborted) {
      reject(Error('已停止分析。'))
      return
    }
    const port = chrome.runtime.connectNative(host)
    let done = false
    const finish = (error?: string, data?: Response) => {
      if (done) return
      done = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      port.disconnect()
      if (error || !data) reject(Error(error || '连接中断。'))
      else resolve(data)
    }
    const abort = () => finish('已停止分析。')
    const timer = setTimeout(() => finish('等待超时，请检查本机连接后重试。'), 330000)
    signal?.addEventListener('abort', abort, { once: true })
    port.onDisconnect.addListener(() => {
      const reason = chrome.runtime.lastError?.message || ''
      finish(
        /not found|forbidden|specified native/i.test(reason)
          ? '尚未连接分析助手。请在「设置」查看安装步骤。'
          : '分析助手已断开。请重新检测连接。',
      )
    })
    port.onMessage.addListener((reply: Response) =>
      finish(reply?.ok ? undefined : reply?.error || '没有收到分析结果。', reply),
    )
    try {
      port.postMessage(payload)
    } catch {
      finish('无法发送图片，请减少图片数量后重试。')
    }
  })
}
export async function status() {
  const res = await request({ type: 'status' })
  if (res.provider !== 'ChatGPT · Codex') throw Error('暂时无法确认登录。')
  return res.provider
}
export type Input = { id: string; name: string; focus?: string }
export async function analyze(
  params: Params,
  selected: Input[],
  combine: boolean,
  signal: AbortSignal,
): Promise<Analysis> {
  const moments: string[] = []
  const images: string[] = [],
    palette: string[] = []
  for (const input of selected) {
    if (signal.aborted) throw Error('已停止分析。')
    const frame = await shot(input.id)
    images.push(await forAnalysis(frame.blob, params.mode === 'deep'))
    palette.push(...frame.palette)
    moments.push(
      !combine && frame.timeMs !== undefined ? '录屏时间点 ' + (frame.timeMs / 1000).toFixed(2) + ' 秒' : '',
    )
  }
  if (!images.length || images.length > 6) throw Error('请选择 1 至 6 张画面。')
  if (images.reduce((n, s) => n + s.length, 0) > 23 * 1024 * 1024)
    throw Error('画面总量太大，请减少图片后再试。')
  const note = selected
    .map((s, i) => (s.focus || moments[i] ? `图 ${i + 1}  ${s.focus || moments[i]}` : ''))
    .filter(Boolean)
    .join('\n')
    .slice(0, 1800)
  const response = await request({ type: 'analyze', images, ...params, palette, note, combine }, signal)
  if (!isReport(response.report)) throw Error('分析结果不完整，请重试。')
  return {
    ...params,
    created: Date.now(),
    inputs: selected.map((i) => i.name),
    frameIds: selected.map((i) => i.id),
    result: response.report,
  }
}
export function designText(item: Item, report: Analysis) {
  const { result: r } = report
  return (
    [
      `# ${item.title} · 设计指南`,
      report.inputs.length > 1 ? '参考画面　' + report.inputs.join('、') : '',
      item.url ? '作品来源　' + item.url : '',
      item.author ? '原作者　' + item.author : '',
      (report.mode === 'deep' ? '深度分析' : '快速分析') + ' · ' + report.lens,
      report.project ? '项目目标　' + report.project : '',
      r.summary,
      '## 设计方向',
      r.direction,
      '## 布局与层级',
      r.layout,
      '## 配色与审美',
      r.aesthetics,
      '封面抽样色　' + item.cover.palette.join('　'),
      '## 设计技巧',
      ...r.techniques.map((t) => '### ' + t.term + '\n\n' + t.meaning + '\n\n' + t.evidence),
      '## 交互与商业目标',
      r.ux,
      '## 推测与待验证项',
      r.caution,
      '## 实践步骤',
      r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
      '## 设计关键词',
      r.keywords.join('、'),
      '## AI 设计提示词',
      r.prompt,
    ]
      .filter(Boolean)
      .join('\n\n') + '\n'
  )
}
export function manualBrief(params: Params) {
  return `以${params.lens === '综合' ? '美术、UI、UX 和产品设计师' : params.lens + '师'}的视角，${params.mode === 'deep' ? '深入' : '快速'}分析我随附的设计参考图。
解释设计方向、审美和构图、排版配色、信息层级与关键技巧。每个技巧给出中英文术语、白话解释和图中证据。指出用户路径、商业目标、潜在问题与改进方案。区分实际可见与推测，不能把推测的动画和效果当作事实。提供可执行的设计步骤、关键词和一段无需原图也能生成同类原创界面的完整中文提示词，包含操作反馈、异常状态、窄屏适配和验收标准。${params.project ? '请把这些方法应用到这个目标项目：' + params.project : ''}`
}
export function frequency(items: Item[]) {
  const words = new Map<string, { count: number; label: string }>()
  for (const item of items) {
    const report = item.reports[0]?.result
    if (!report) continue
    const keys = new Set<string>()
    for (const term of report.techniques) {
      const key =
        term.term
          .split(/[A-Za-z(（]/)[0]
          .trim()
          .toLowerCase() || term.term.toLowerCase()
      if (keys.has(key)) continue
      keys.add(key)
      const prev = words.get(key)
      words.set(key, { label: prev?.label || term.term, count: (prev?.count || 0) + 1 })
    }
  }
  return [...words.values()].sort((a, b) => b.count - a.count)
}
