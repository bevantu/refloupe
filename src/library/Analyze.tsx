import { describeEngine, providers, type Preferences, type Route } from '../../bridge/models.mjs'
import { isLesson } from '../../bridge/contract.mjs'
import { activeRoute } from '../shared/preferences.ts'
import { useEffect, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clipboard,
  Columns2,
  Compass,
  Crosshair,
  Layers3,
  Lightbulb,
  ListChecks,
  MousePointer2,
  Palette as PaletteIcon,
  PanelTop,
  Ruler,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Square,
} from 'lucide-react'
import {
  lenses,
  type Analysis,
  type Item,
  type Lens,
  type Mode,
  type Notice,
  type Params,
} from '../shared/model.ts'
import { designText, manualBrief, type Input } from '../shared/analysis.ts'
import { CopyButton, Dialog, Loader, Thumb, stamp } from './common.tsx'
import { download } from '../shared/backup.ts'

import { LessonView, Rules, Prompts, type PromptKind } from './Language.tsx'
import { Measurements } from './Measurements.tsx'
import { CompareView } from './Compare.tsx'

export type Job = { id: string; started: number; mode: Mode; route: Route; stage?: string; cancel: () => void }
export type AnalysisActions = {
  notify: Notice
  prefs: Preferences
  linked: boolean
  settings: () => void
  job?: Job
  start: (id: string, params: Params, inputs: Input[], combine: boolean) => Promise<boolean>
  refresh: () => Promise<void>
}
function AnalysisOptions({ params, set }: { params: Params; set: (p: Params) => void }) {
  const [pro, setPro] = useState(() => params.lens !== '综合' || !!params.precise)
  const customized = params.lens !== '综合' || (params.mode === 'deep' && !!params.precise)
  return (
    <>
      <div className="modes">
        {(['quick', 'deep'] as Mode[]).map((mode) => (
          <button
            type="button"
            className={params.mode === mode ? 'active' : ''}
            key={mode}
            onClick={() => set({ ...params, mode })}
            aria-pressed={params.mode === mode}
          >
            {mode === 'quick' ? <Lightbulb /> : <Layers3 />}
            <span>
              <strong>{mode === 'quick' ? '快速分析' : '深度分析'}</strong>
              <small>{mode === 'quick' ? '抓住核心手法与关键词' : '讲透成因、反例与细节'}</small>
            </span>
            {params.mode === mode && <Check />}
          </button>
        ))}
      </div>
      <label className="field">
        应用到我的项目 <small>可选，填写后另生成项目提示词</small>
        <textarea
          rows={3}
          value={params.project}
          onChange={(e) => set({ ...params, project: e.target.value })}
          maxLength={1600}
          placeholder="比如，为吉他指板训练工具设计首页，保留参考图的配色和留白。"
        />
      </label>
      <div className={'pro-options' + (pro ? ' open' : '')}>
        <button type="button" className="pro-toggle" aria-expanded={pro} onClick={() => setPro(!pro)}>
          <SlidersHorizontal />
          <span>专业选项</span>
          {customized && <em>{params.lens !== '综合' ? params.lens : '含精修规范'}</em>}
          <ChevronDown />
        </button>
        {pro && (
          <div className="pro-body">
            <label className="field">
              分析视角
              <select value={params.lens} onChange={(e) => set({ ...params, lens: e.target.value as Lens })}>
                {lenses.map((l) => (
                  <option key={l} value={l}>
                    {l === '综合' ? '综合 · 默认推荐（适合多数人）' : l}
                  </option>
                ))}
              </select>
            </label>
            {params.mode === 'deep' && (
              <label className="check-option">
                <input
                  type="checkbox"
                  checked={!!params.precise}
                  onChange={(e) => set({ ...params, precise: e.target.checked })}
                />
                <span>向模型附带原图尺寸与色彩占比，并额外生成工程精修规范与 Design Tokens（默认关闭）</span>
              </label>
            )}
          </div>
        )}
      </div>
    </>
  )
}
function Launch({
  run,
  blocked,
  linked,
  prefs,
  settings,
  params,
  notify,
  other,
  focus,
}: {
  run: () => void
  blocked: boolean
  prefs: Preferences
  linked: boolean
  settings: () => void
  params: Params
  notify: Notice
  other: boolean
  focus?: string[]
}) {
  const route = activeRoute(prefs, params.mode)
  return (
    <>
      {route ? (
        <>
          <button className="engine-line" onClick={settings} title="修改大模型设置">
            <Settings2 />
            <span>{describeEngine(route)}</span>
            <strong>更改</strong>
          </button>
          <button className="btn solid full" disabled={blocked || other} onClick={run}>
            <Sparkles />
            {other ? '另一件作品正在分析' : '开始' + (params.mode === 'quick' ? '快速' : '深度') + '分析'}
            <ArrowRight />
          </button>
        </>
      ) : (
        <button className="btn solid full" onClick={settings}>
          <Settings2 />
          {linked ? '选择分析模型' : '连接大模型进行分析'} <ArrowRight />
        </button>
      )}
      <p className="caption privacy">
        {route
          ? '点击分析会把所选画面、录屏时间点（如有）、取样色值' +
            (params.mode === 'deep' && params.precise ? '、原图尺寸与色彩占比' : '') +
            '及需求发给' +
            (route.baseUrl || providers[route.provider]) +
            '。' +
            (route.provider === 'codex' ? '使用当前 ChatGPT 账号的额度。' : '使用此 API 的额度，可能按量计费。')
          : '连接需要本机分析助手。也可以复制分析要求，附上原图发给自己的 AI。'}
      </p>
      {!route && (
        <CopyButton notify={notify} value={manualBrief(params, focus)}>
          复制分析要求
        </CopyButton>
      )}
    </>
  )
}
export function Working({ job }: { job: Job }) {
  const [time, set] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="working" role="status">
      <Loader />
      <h3>
        正在{job.mode === 'quick' ? '快速' : '深度'}分析 ·{' '}
        {Math.max(0, Math.floor((time - job.started) / 1000))} 秒
      </h3>
      <p>{job.stage || describeEngine(job.route)}</p>
      <p>你可以在灵感库里继续浏览。分析结束后，报告会保存在这件作品中。请保留这个标签页。</p>
      <button className="btn small" onClick={job.cancel}>
        <Square />
        停止分析
      </button>
    </div>
  )
}
export function AnalysisForm({
  item,
  settings,
  linked,
  prefs,
  notify,
  start,
  job,
  back,
  initial,
  project,
}: { item: Item; back?: () => void; initial?: Analysis; project: string } & AnalysisActions) {
  const [params, set] = useState<Params>({
    mode: initial?.mode || 'quick',
    lens: initial?.lens || '综合',
    project,
    precise: initial?.precise,
  })
  const [excluded, setExcluded] = useState<string[]>([]),
    [error, setError] = useState('')
  const selected = item.shots.length === 1 ? item.shots : item.shots.filter((s) => !excluded.includes(s))
  async function launch() {
    setError('')
    const inputs = selected.map((id) => ({
      id,
      name: item.title + (item.shots.length > 1 ? ' · 画面 ' + (item.shots.indexOf(id) + 1) : ''),
    }))
    try {
      if (await start(item.id, params, inputs, false)) back?.()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <div className="analysis-form">
      <div className="panel-title">
        <h2>拆解这件设计</h2>
        {back && (
          <button className="plain" onClick={back}>
            返回报告
          </button>
        )}
      </div>
      <p className="muted">讲清它好在哪里、有哪些值得记住的设计词，以及怎么跟 AI 描述这种感觉。</p>
      {item.shots.length > 1 && (
        <div className="field">
          选择画面　
          <small>
            已选 {selected.length} / {item.shots.length}
          </small>
          <div className="thumbs">
            {item.shots.map((id, i) => (
              <button
                key={id}
                className={'thumb ' + (selected.includes(id) ? 'active' : '')}
                aria-label={'选择画面 ' + (i + 1)}
                aria-pressed={selected.includes(id)}
                onClick={() =>
                  setExcluded(excluded.includes(id) ? excluded.filter((s) => s !== id) : [...excluded, id])
                }
              >
                <Thumb id={id} />
                {selected.includes(id) && <Check />}
              </button>
            ))}
          </div>
        </div>
      )}
      {!selected.length && <p className="caption">至少选一张画面才能分析。</p>}
      {item.reports.length >= 15 && (
        <p className="caption">每件作品保留最近 15 份报告。继续前可先导出最早的一份。</p>
      )}
      <AnalysisOptions params={params} set={set} />
      <Launch
        {...{ params, linked, prefs, settings, notify }}
        run={launch}
        blocked={!selected.length}
        other={!!job}
      />
      {error && (
        <p className="error msg" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
export function Mix({
  items,
  close,
  settings,
  linked,
  prefs,
  notify,
  start,
  job,
}: { items: Item[]; close: () => void } & AnalysisActions) {
  const [params, set] = useState<Params>({ mode: 'deep', lens: '综合', project: '' })
  const [notes, setNotes] = useState<string[]>(items.map(() => ''))
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function launch() {
    setBusy(true)
    setError('')
    try {
      const ok = await start(
        items[0].id,
        params,
        items.map((it, i) => ({ id: it.cover.id, name: it.title, focus: notes[i] })),
        true,
      )
      if (ok) {
        close()
        location.hash = 'item/' + items[0].id
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="融合设计" wide close={close}>
      {busy && job ? (
        <Working job={job} />
      ) : (
        <>
          <p className="muted">使用每件作品的封面。报告会存入第一件作品「{items[0].title}」。</p>
          <div className="mix-inputs">
            {items.map((it, i) => (
              <label key={it.id}>
                <img alt="" src={it.cover.thumb} />
                <div>
                  <strong>
                    图 {i + 1} · {it.title}
                  </strong>
                  <input
                    placeholder={
                      ['借鉴哪一部分？例如配色', '例如信息层级', '例如按钮和留白'][i] || '想借鉴的部分'
                    }
                    maxLength={240}
                    value={notes[i]}
                    onChange={(e) => setNotes(notes.map((n, j) => (i === j ? e.target.value : n)))}
                  />
                </div>
              </label>
            ))}
          </div>
          {items[0].reports.length >= 15 && (
            <p className="caption">每件作品保留最近 15 份报告。继续前可先导出最早的一份。</p>
          )}
          <AnalysisOptions params={params} set={set} />
          <Launch
            {...{ params, linked, prefs, settings, notify }}
            run={launch}
            focus={notes}
            blocked={busy}
            other={!!job}
          />
          {error && (
            <p className="error msg" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}
export function ReportView({
  item,
  analysis,
  activeFrameId,
  prefs,
  settings,
  refresh,
  notify,
  reanalyze,
  select,
  marked,
  mark,
  onInspect,
}: {
  item: Item
  analysis: Analysis
  activeFrameId?: string
  prefs: Preferences
  settings: () => void
  refresh: () => Promise<void>
  notify: Notice
  reanalyze: (draft?: string) => void
  select: (index: number) => void
  marked: number
  mark: (index: number) => void
  onInspect?: (frameId?: string) => void
}) {
  const [page, setPage] = useState<'read' | 'copy' | 'measure' | 'compare'>('read')
  const [kind, setKind] = useState<PromptKind>('ui')
  const [draft, change] = useState(analysis.project)
  const r = analysis.result
  const lesson = isLesson(r)
  const text = designText(item, analysis)
  return (
    <div className="report">
      <div className="report-top">
        <label className="report-history">
          <select
            aria-label="切换分析报告"
            value={item.reports.indexOf(analysis)}
            onChange={(e) => select(Number(e.target.value))}
          >
            {item.reports.map((a, i) => (
              <option key={a.created} value={i}>
                {item.example &&
                i === item.reports.length - 1 &&
                item.example === 'orbit' &&
                a.created === item.created
                  ? '示例 · '
                  : ''}
                {!isLesson(a.result) ? '旧版 · ' : ''}
                {a.mode === 'deep' ? '深度' : '快速'} · {a.lens} · {stamp(a.created)}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <button className="btn small" onClick={() => reanalyze()}>
          <Sparkles />
          再次分析
        </button>
      </div>
      <div className="engine-receipt">
        <Settings2 />
        {analysis.engine
          ? describeEngine(analysis.engine)
          : item.example && analysis.created === item.created
            ? '内置示例 · 查看不消耗额度'
            : '历史报告 · 当时未记录模型'}
      </div>
      <div className="tabs">
        <button
          aria-pressed={page === 'read'}
          className={page === 'read' ? 'on' : ''}
          onClick={() => setPage('read')}
        >
          <BookOpen />
          设计拆解
        </button>
        {!lesson && !!analysis.measures?.length && (
          <button
            aria-pressed={page === 'measure'}
            className={page === 'measure' ? 'on' : ''}
            onClick={() => {
              mark(-1)
              setPage('measure')
            }}
          >
            <Ruler />
            原图量测
          </button>
        )}
        <button
          aria-pressed={page === 'copy'}
          className={page === 'copy' ? 'on' : ''}
          onClick={() => {
            mark(-1)
            setPage('copy')
          }}
        >
          <Clipboard />
          AI 提示词
        </button>
        <button
          aria-pressed={page === 'compare'}
          className={page === 'compare' ? 'on' : ''}
          onClick={() => {
            mark(-1)
            setPage('compare')
          }}
        >
          <Columns2 />
          对照验收
        </button>
      </div>
      {page === 'read' && analysis.inputs.length > 1 && (
        <p className="caption">参考画面　{analysis.inputs.join('、')}</p>
      )}
      {page === 'read' && analysis.project && <p className="caption">目标项目　{analysis.project}</p>}
      {page === 'read' ? (
        <>
          <p className="lead">{r.summary}</p>
          {lesson ? (
            <LessonView
              item={item}
              analysis={analysis}
              notify={notify}
              marked={marked}
              mark={mark}
              onInspect={onInspect}
            />
          ) : (
            <>
              {r.language ? (
                <Rules report={r} />
              ) : (
                <>
                  <section>
                    <h3>
                      <Compass />
                      设计方向
                    </h3>
                    <p>{r.direction}</p>
                  </section>
                  <section>
                    <h3>
                      <PanelTop />
                      布局与层级
                    </h3>
                    <p>{r.layout}</p>
                  </section>
                  <section>
                    <h3>
                      <PaletteIcon />
                      配色与审美
                    </h3>
                    <p>{r.aesthetics}</p>
                  </section>
                </>
              )}
              <section>
                <h3>
                  <Lightbulb />
                  设计技巧
                </h3>
                {r.techniques.map((t, i) => (
                  <div key={i} className="technique">
                    <div className="technique-head">
                      <h4>{t.term}</h4>
                      {t.spot &&
                        t.spot.image > 0 &&
                        (item.shots.includes(analysis.frameIds?.[t.spot.image - 1] ?? '') ||
                          analysis.frameIds?.includes(analysis.frameIds?.[t.spot.image - 1] ?? '')) && (
                          <button
                            className="pin-toggle"
                            aria-pressed={marked === i}
                            aria-label={'查看位置 ' + t.term}
                            onClick={() => mark(marked === i ? -1 : i)}
                          >
                            <Crosshair />
                            {marked === i ? '收起标记' : '看位置'}
                          </button>
                        )}
                    </div>
                    <p>{t.meaning}</p>
                    <p>{t.evidence}</p>
                  </div>
                ))}
              </section>
              <section>
                <h3>
                  <MousePointer2 />
                  {r.language ? '推测与待验证项' : '交互与商业目标'}
                </h3>
                {!r.language && (
                  <>
                    <p>{r.ux}</p>
                    <h4>需要验证</h4>
                  </>
                )}
                <p>{r.caution}</p>
              </section>
              <section>
                <h3>
                  <ListChecks />
                  从零开始做
                </h3>
                <ol>
                  {r.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </section>
            </>
          )}
          <button
            className="btn solid full"
            onClick={() => {
              mark(-1)
              setPage('copy')
              document.querySelector('.analysis-panel')?.scrollTo({ top: 0, behavior: 'smooth' })
              document.querySelector('.tabs')?.scrollIntoView({ block: 'nearest' })
            }}
          >
            查看 AI 提示词 <ArrowRight />
          </button>
        </>
      ) : page === 'measure' ? (
        <Measurements analysis={analysis} notify={notify} onExpand={onInspect} />
      ) : page === 'compare' ? (
        <CompareView
          item={item}
          analysis={analysis}
          activeFrameId={activeFrameId}
          prefs={prefs}
          settings={settings}
          notify={notify}
        />
      ) : (
        <Prompts
          {...{ item, analysis, prefs, settings, refresh, notify, reanalyze, draft, change, kind, setKind }}
        />
      )}
      <div className="report-foot">
        <CopyButton value={text} notify={notify}>
          复制报告
        </CopyButton>
        <button className="btn small" onClick={() => download(text, 'DESIGN.md')}>
          <ArrowDownToLine />
          导出 DESIGN.md
        </button>
      </div>
    </div>
  )
}
