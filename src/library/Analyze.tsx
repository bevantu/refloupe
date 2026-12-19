import { useEffect, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clipboard,
  Compass,
  Layers3,
  Lightbulb,
  ListChecks,
  MousePointer2,
  Palette as PaletteIcon,
  PanelTop,
  Settings2,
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

export type Job = { id: string; started: number; mode: Mode; cancel: () => void }
export type AnalysisActions = {
  notify: Notice
  linked: boolean
  settings: () => void
  job?: Job
  start: (id: string, params: Params, inputs: Input[], combine: boolean) => Promise<boolean>
}
function AnalysisOptions({ params, set }: { params: Params; set: (p: Params) => void }) {
  return (
    <>
      <div className="modes">
        {(['quick', 'deep'] as Mode[]).map((mode) => (
          <button
            className={params.mode === mode ? 'active' : ''}
            key={mode}
            onClick={() => set({ ...params, mode })}
            aria-pressed={params.mode === mode}
          >
            {mode === 'quick' ? <Lightbulb /> : <Layers3 />}
            <span>
              <strong>{mode === 'quick' ? '快速分析' : '深度分析'}</strong>
              <small>{mode === 'quick' ? '提炼关键手法' : '展开细节与实践步骤'}</small>
            </span>
            {params.mode === mode && <Check />}
          </button>
        ))}
      </div>
      <label className="field">
        分析视角
        <select value={params.lens} onChange={(e) => set({ ...params, lens: e.target.value as Lens })}>
          {lenses.map((l) => (
            <option key={l} value={l}>
              {l === '综合' ? '综合 · 美术、UI、UX 与商业' : l}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        应用到我的项目 <small>可选</small>
        <textarea
          rows={3}
          value={params.project}
          onChange={(e) => set({ ...params, project: e.target.value })}
          maxLength={1600}
          placeholder="比如，为吉他指板训练工具设计首页，保留参考图的配色和留白。"
        />
      </label>
    </>
  )
}
function Launch({
  run,
  blocked,
  linked,
  settings,
  params,
  notify,
  other,
}: {
  run: () => void
  blocked: boolean
  linked: boolean
  settings: () => void
  params: Params
  notify: Notice
  other: boolean
}) {
  return (
    <>
      {linked ? (
        <button className="btn solid full" disabled={blocked || other} onClick={run}>
          <Sparkles />
          {other ? '另一件作品正在分析' : '开始' + (params.mode === 'quick' ? '快速' : '深度') + '分析'}
          <ArrowRight />
        </button>
      ) : (
        <button className="btn solid full" onClick={settings}>
          <Settings2 />
          连接 ChatGPT 进行分析 <ArrowRight />
        </button>
      )}
      <p className="caption privacy">
        {linked
          ? '点击分析会把所选画面、抽样色值及需求发给本机 Codex，使用当前 ChatGPT 账号的额度。'
          : '连接需要本机分析助手。也可以复制分析要求，附上原图发给自己的 AI。'}
      </p>
      {!linked && (
        <CopyButton notify={notify} value={manualBrief(params)}>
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
  notify,
  start,
  job,
  back,
  initial,
}: { item: Item; back?: () => void; initial?: Analysis } & AnalysisActions) {
  const [params, set] = useState<Params>({
    mode: initial?.mode || 'quick',
    lens: initial?.lens || '综合',
    project: initial?.project || '',
  })
  const [ids, setIds] = useState(item.shots),
    [error, setError] = useState('')
  const selected = item.shots.filter((s) => ids.includes(s))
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
      <p className="muted">从画面里找出有用的技巧，生成可直接交给 AI 的设计要求。</p>
      {item.shots.length > 1 && (
        <div className="field">
          选择画面
          <div className="thumbs">
            {item.shots.map((id, i) => (
              <button
                key={id}
                className={'thumb ' + (ids.includes(id) ? 'active' : '')}
                aria-label={'选择画面 ' + (i + 1)}
                aria-pressed={ids.includes(id)}
                onClick={() => setIds(ids.includes(id) ? ids.filter((s) => s !== id) : [...ids, id])}
              >
                <Thumb id={id} />
                {ids.includes(id) && <Check />}
              </button>
            ))}
          </div>
        </div>
      )}
      <AnalysisOptions params={params} set={set} />
      <Launch {...{ params, linked, settings, notify }} run={launch} blocked={!selected.length} other={!!job} />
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
          <AnalysisOptions params={params} set={set} />
          <Launch {...{ params, linked, settings, notify }} run={launch} blocked={busy} other={!!job} />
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
  notify,
  reanalyze,
  select,
}: {
  item: Item
  analysis: Analysis
  notify: Notice
  reanalyze: () => void
  select: (index: number) => void
}) {
  const [page, setPage] = useState<'read' | 'copy'>('read')
  const r = analysis.result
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
                {a.mode === 'deep' ? '深度' : '快速'} · {a.lens} · {stamp(a.created)}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <button className="btn small" onClick={reanalyze}>
          <Sparkles />
          再次分析
        </button>
      </div>
      <div className="tabs">
        <button className={page === 'read' ? 'on' : ''} onClick={() => setPage('read')}>
          <BookOpen />
          设计拆解
        </button>
        <button className={page === 'copy' ? 'on' : ''} onClick={() => setPage('copy')}>
          <Clipboard />
          AI 提示词
        </button>
      </div>
      {analysis.inputs.length > 1 && <p className="caption">参考画面　{analysis.inputs.join('、')}</p>}
      {analysis.project && <p className="caption">目标项目　{analysis.project}</p>}
      {page === 'read' ? (
        <>
          <p className="lead">{r.summary}</p>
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
          <section>
            <h3>
              <Lightbulb />
              设计技巧
            </h3>
            {r.techniques.map((t, i) => (
              <div key={i} className="technique">
                <h4>{t.term}</h4>
                <p>{t.meaning}</p>
                <p>{t.evidence}</p>
              </div>
            ))}
          </section>
          <section>
            <h3>
              <MousePointer2 />
              交互与商业目标
            </h3>
            <p>{r.ux}</p>
            <h4>需要验证</h4>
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
          <button
            className="btn solid full"
            onClick={() => {
              setPage('copy')
              document.querySelector('.analysis-panel')?.scrollTo({ top: 0, behavior: 'smooth' })
              document.querySelector('.tabs')?.scrollIntoView({ block: 'nearest' })
            }}
          >
            查看 AI 提示词 <ArrowRight />
          </button>
        </>
      ) : (
        <>
          <section className="prompt-section">
            <div className="panel-title">
              <h3>设计关键词</h3>
              <CopyButton value={r.keywords.join(', ')} notify={notify}>
                复制关键词
              </CopyButton>
            </div>
            <div className="chips">
              {r.keywords.map((k, i) => (
                <button
                  className="chip"
                  title="复制关键词"
                  key={i}
                  onClick={() =>
                    navigator.clipboard
                      .writeText(k)
                      .then(() => notify('已复制 ' + k))
                      .catch(() => notify(k))
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          </section>
          <section>
            <div className="panel-title">
              <h3>完整提示词</h3>
              <CopyButton value={r.prompt} notify={notify} primary>
                复制提示词
              </CopyButton>
            </div>
            <p className="prompt">{r.prompt}</p>
          </section>
          <button className="plain" onClick={reanalyze}>
            <Sparkles />
            换个项目，重新生成
          </button>
        </>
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
