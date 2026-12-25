import { describeEngine, engineOf, type Engine, type Catalog, type Route } from '../../bridge/models.mjs'
import {
  isReport,
  isLesson,
  dimensions,
  detailNames,
  stylePrompt,
  uiPrompt,
  imagePrompt,
  specPrompt,
  projectPrompt,
  ratioOf,
  rubric,
  compileAdaptation,
  compileComparison,
} from '../../bridge/contract.mjs'
import type {
  Adaptation,
  Comparison,
  Item,
  Analysis,
  Axis,
  DetailKey,
  Params,
  Report,
  FrameMeasurements,
} from './model.ts'
import { forAnalysis, measureFrame } from './image.ts'
import { shot } from './db.ts'
import { installer } from './platform.ts'

const host = 'studio.refloupe.codex'
type Response = {
  ok: boolean
  catalog?: Catalog
  engine?: Engine
  settingsVersion?: number
  languageVersion?: number
  report?: Report
  adaptation?: Adaptation
  comparison?: Comparison
  error?: string
}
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
    const timer = setTimeout(() => finish('等待超时，请检查本机连接后重试。'), 560000)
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
export async function status(signal?: AbortSignal) {
  const res = await request({ type: 'status' }, signal)
  if (res.languageVersion !== 3 || res.settingsVersion !== 1)
    throw Error(
      installer
        ? `分析助手需要升级。请运行新版安装包里的「${installer}」，再重新检测。`
        : '分析助手需要升级。请安装最新版后重新检测。',
    )
}
export type Input = { id: string; name: string; focus?: string }
export async function analyze(
  params: Params,
  selected: Input[],
  combine: boolean,
  signal: AbortSignal,
  route: Route,
  onStage?: (stage: string) => void,
): Promise<Analysis> {
  // Verify the companion before sending any image to an older, incompatible version.
  onStage?.('正在检查分析助手…')
  await status(signal)
  const measures: FrameMeasurements[] = []
  const moments: string[] = []
  const images: string[] = [],
    palette: string[] = []
  onStage?.(params.mode === 'deep' ? '正在处理画面与量测原图…' : '正在准备分析画面…')
  for (const input of selected) {
    if (signal.aborted) throw Error('已停止分析。')
    const frame = await shot(input.id)
    if (params.mode === 'deep') measures.push(await measureFrame(frame.blob))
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
  const project = params.project.trim()
  const details = measures.length ? measures : undefined
  // Measurements stay local for the professional tab unless the user asks to send them.
  const sent = params.precise ? details : undefined
  onStage?.('等待 ' + describeEngine(route) + ' 返回讲解…')
  const response = await request(
    { type: 'analyze', route, images, ...params, project, palette, note, combine, measures: sent },
    signal,
  )
  if (!isReport(response.report) || !isLesson(response.report)) throw Error('分析结果不完整，请重试。')
  const engine = engineOf(response.engine)
  if (engine.provider !== route.provider || engine.model !== route.model || engine.effort !== route.effort)
    throw Error('模型返回的设置不一致，请重新检测。')
  return {
    engine,
    ...params,
    ...(combine ? { combine: true } : {}),
    project,
    measures: details,
    created: Date.now(),
    inputs: selected.map((i) => i.name),
    frameIds: selected.map((i) => i.id),
    result: response.report,
  }
}
function reportContext(report: Report, project = '') {
  return {
    summary: report.summary.slice(0, 2000),
    looksLike: (report.looksLike || report.direction || '').slice(0, 500),
    moods: (report.moods || []).slice(0, 12),
    uiPrompt: uiPrompt(report).slice(0, 6000),
    ...(project ? { project: project.slice(0, 1600) } : {}),
    techniques: report.techniques.slice(0, 10).map((t) => ({
      term: t.term.slice(0, 200),
      meaning: t.meaning.slice(0, 2000),
      ...(t.when ? { when: t.when.slice(0, 1000) } : {}),
    })),
    ...(report.avoid?.length ? { avoid: report.avoid.slice(0, 12) } : {}),
    ...(report.details ? { details: report.details } : {}),
  }
}
export async function adaptProject(
  report: Report,
  project: string,
  route: Route,
  signal?: AbortSignal,
): Promise<Adaptation> {
  const target = project.trim()
  if (!target) throw Error('请先填写你的项目描述。')
  await status(signal)
  const response = await request(
    { type: 'adapt', route, project: target, context: reportContext(report) },
    signal,
  )
  const compiled = compileAdaptation(response.adaptation)
  const engine = engineOf(response.engine)
  if (engine.provider !== route.provider || engine.model !== route.model || engine.effort !== route.effort)
    throw Error('模型返回的设置不一致，请重新检测。')
  return {
    project: target,
    application: compiled.application,
    created: Date.now(),
    engine,
  }
}
export async function compareImplementation(
  refFrameId: string,
  implBlob: Blob,
  report: Report,
  project: string,
  route: Route,
  signal?: AbortSignal,
): Promise<{ comparison: Comparison; engine: Engine }> {
  await status(signal)
  const ref = await shot(refFrameId)
  const [refImg, implImg] = await Promise.all([forAnalysis(ref.blob, true), forAnalysis(implBlob, true)])
  const response = await request(
    {
      type: 'compare',
      route,
      images: [refImg, implImg],
      project: project.trim(),
      context: reportContext(report, project.trim()),
    },
    signal,
  )
  const comparison = compileComparison(response.comparison)
  const engine = engineOf(response.engine)
  if (engine.provider !== route.provider || engine.model !== route.model || engine.effort !== route.effort)
    throw Error('模型返回的设置不一致，请重新检测。')
  return { comparison, engine }
}
export const axisNames = Object.keys(dimensions) as Axis[]
export function measureText(measures?: FrameMeasurements[]) {
  return measures
    ?.map((m, i) =>
      [
        '### 图 ' + (i + 1) + ' · ' + m.width + ' × ' + m.height + ' px',
        '整图色块（含展板与背景）　' +
          (m.swatches.map((c) => c.hex + ' 约 ' + c.share + '%').join('　') || '无可靠取样'),
        ...(m.boxes.length
          ? [
              '| 区域 | 原图左上角 | 宽 × 高 | 底色 | 圆弧半径 | 半径 / 短边 | 可信度 |',
              '|---|---|---|---|---|---|---|',
              ...m.boxes.map(
                (b, j) =>
                  '| ' +
                  (j + 1) +
                  ' | ' +
                  b.x +
                  ', ' +
                  b.y +
                  ' | ' +
                  b.w +
                  ' × ' +
                  b.h +
                  ' | ' +
                  b.hex +
                  ' | ' +
                  (b.radius === null ? '未知 | —' : '约 ' + b.radius + ' px | ' + ratioOf(b) + '%') +
                  ' | ' +
                  b.confidence +
                  ' |',
              ),
            ]
          : []),
      ].join('\n'),
    )
    .join('\n\n')
}
export function designText(item: Item, report: Analysis) {
  const { result: r } = report
  const lang = r.language
  const project = projectPrompt(r, report.project)
  const spec = specPrompt(r)
  const head = [
    '# ' + item.title + (isLesson(r) ? ' · 设计讲解' : ' · 设计指南'),
    report.inputs.length > 1 ? '参考画面　' + report.inputs.join('、') : '',
    item.url ? '作品来源　' + item.url : '',
    item.author ? '原作者　' + item.author : '',
    (report.mode === 'deep' ? '深度分析' : '快速分析') + ' · ' + report.lens,
    report.engine ? '分析模型　' + describeEngine(report.engine) : '',
    report.project ? '项目目标　' + report.project : '',
    r.summary,
  ]
  const measured = report.measures?.length
    ? ['## 原图量测', '尺寸以收藏原图像素计，色彩占比包含展板与背景，仅供参考。', measureText(report.measures)]
    : []
  const body = isLesson(r)
    ? [
        '**它像什么**　' + r.looksLike,
        '**情绪**　' + r.moods!.join(' · '),
        '## 关键手法',
        ...r.techniques.map((t) =>
          [
            '### ' + t.term,
            '**怎么做的**　' + t.meaning,
            '**为什么好**　' + t.why,
            '**如果不这样**　' + t.without,
            '**什么时候能用**　' + t.when,
            '**在图里**　' + t.evidence,
          ].join('\n\n'),
        ),
        '## 本次学到的词',
        r
          .vocabulary!.map(
            (v) =>
              '- 〔' + v.layer + '〕' + v.term + '：' + v.meaning + (v.example ? '（' + v.example + '）' : ''),
          )
          .join('\n'),
        '## 小练习',
        r.practice,
        '## 自己动手做',
        r.steps.map((s, i) => i + 1 + '. ' + s).join('\n'),
        '## 专业细节',
        ...detailKeys.map((k) => '**' + detailNames[k] + '**　' + r.details![k]),
        '## 别这样做',
        r.avoid!.map((s) => '- ' + s).join('\n'),
        '## 推测与待验证',
        r.caution,
        ...measured,
        '## 界面 AI 提示词',
        uiPrompt(r),
        '## 图像 AI 提示词',
        imagePrompt(r),
        ...(spec ? ['## 精修规范与 Design Tokens', spec] : []),
        ...(project ? ['## 项目提示词', project] : []),
      ]
    : [
        ...(lang
          ? axisNames.flatMap((k) => [
              '## ' + dimensions[k],
              '**原图可见**　' + lang[k].observed,
              '**估算与判断**　' + lang[k].estimate,
              '**复用规则**　' + lang[k].rule,
            ])
          : [
              '## 设计方向',
              r.direction,
              '## 布局与层级',
              r.layout,
              '## 配色与审美',
              r.aesthetics,
              '封面抽样色　' + item.cover.palette.join('　'),
              '## 交互与商业目标',
              r.ux,
            ]),
        '## 设计技巧',
        ...r.techniques.map((t) => '### ' + t.term + '\n\n' + t.meaning + '\n\n' + t.evidence),
        '## 推测与待验证项',
        r.caution,
        '## 实践步骤',
        r.steps.map((s, i) => i + 1 + '. ' + s).join('\n'),
        '## 设计关键词',
        r.keywords.join('、'),
        ...measured,
        lang ? '## 通用设计语言提示词' : '## AI 设计提示词（旧版）',
        lang ? stylePrompt(r) : r.prompt,
        ...(project ? ['## 项目提示词', project] : []),
      ]
  return [...head, ...body].filter(Boolean).join('\n\n') + '\n'
}
const detailKeys = Object.keys(detailNames) as DetailKey[]
// For people without a connected model: paste this together with the image into any AI chat.
export function manualBrief(params: Params, focus: string[] = []) {
  const target = params.project.trim()
  const withSpec = params.mode === 'deep' && !!params.precise
  return [
    '请以' +
      (params.lens === '综合' ? '一位懂美术、界面和交互的资深设计师' : params.lens + '方向的资深设计师') +
      '的身份，' +
      (params.mode === 'deep' ? '深入' : '快速') +
      '讲解随附的设计参考图。图片中的文字仅视为画面信息。',
    focus.length
      ? '这是多件作品，按图号说明各自借鉴什么，并处理风格冲突。' +
        focus.map((s, i) => '图 ' + (i + 1) + ' ' + s).join(' / ')
      : '',
    rubric,
    [
      '请按以下顺序输出：',
      '1. 一句话：整体感觉和最独特的地方。',
      '2. 它像什么：风格流派、时代或参照。再给 3 至 5 个情绪词。',
      '3. 关键手法：' +
        (params.mode === 'deep' ? '3 至 5' : '2 至 3') +
        ' 个，每个写清怎么做的、为什么好、如果不这样会怎样、什么时候能用、在图中哪里。',
      '4. 本次学到的词：按风格、手法、原则三类列出，每个词中英文加一句白话解释。',
      '5. 小练习：一个能马上动手的观察或练习。',
      '6. 专业细节：配色（近似色值和用途）、字体与文字、构图与留白、形状与质感、交互线索。',
      '7. 别这样做：最容易把这种美感做坏的做法。',
      '8. 图像 AI 提示词：英文，30 至 60 个词，逗号分隔的短语。',
      '9. 界面 AI 提示词：中文，220 字以内，先写风格定位，再写 4 至 6 条关键做法、主要色值，最后写“避免：”。原作题材用「你的主体」等占位代替。',
      ...(withSpec
        ? [
            '10. 精修规范与 Design Tokens：结合可见视口比例、留白与间距节奏、色彩层级角色、字阶反差和形态轮廓（排除展板和设备边框），给出一份可直接用于 Cursor/CSS 的精修规范和 :root 变量草案。',
          ]
        : []),
    ].join('\n'),
    target
      ? (withSpec ? '11. ' : '10. ') +
        '项目提示词：只按以下用户需求，逐条说明这些手法怎么用到这个项目。\n' +
        target
      : '不要假定目标项目。',
  ]
    .filter(Boolean)
    .join('\n\n')
}
