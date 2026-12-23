import { useRef, useState } from 'react'
import { type Preferences, describeEngine } from '../../bridge/models.mjs'
import {
  CheckCircle2,
  Columns2,
  Eye,
  ImagePlus,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { activeRoute } from '../shared/preferences.ts'
import { compareImplementation } from '../shared/analysis.ts'
import { readable, type Analysis, type Comparison, type Item, type Notice } from '../shared/model.ts'
import { accept, CopyButton, Loader, useObject, useShot } from './common.tsx'

export function CompareView({
  item,
  analysis,
  activeFrameId,
  prefs,
  settings,
  notify,
}: {
  item: Item
  analysis: Analysis
  activeFrameId?: string
  prefs: Preferences
  settings: () => void
  notify: Notice
}) {
  const frames = analysis.frameIds?.length ? analysis.frameIds : item.shots
  const [refId, setRefId] = useState(() =>
    activeFrameId && frames.includes(activeFrameId) ? activeFrameId : frames[0],
  )
  const [implFile, setImplFile] = useState<File>()
  const [mode, setMode] = useState<'side' | 'slider'>('side')
  const [split, setSplit] = useState(50)
  const [gray, setGray] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ comparison: Comparison; engine: string }>()
  const fileRef = useRef<HTMLInputElement>(null)
  const { href: refUrl } = useShot(refId)
  const implUrl = useObject(implFile)

  function pick(list: FileList | File[] | null) {
    const first = Array.from(list || []).find((f) => f.type.startsWith('image/'))
    if (!first) return
    setImplFile(first)
    setResult(undefined)
    setError('')
  }

  async function runCompare() {
    if (!implFile || !refId || busy) return
    const route = activeRoute(prefs, 'deep') || activeRoute(prefs, 'quick')
    if (!route) {
      notify('请先在大模型设置中选择支持看图的模型。')
      settings()
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await compareImplementation(refId, implFile, analysis.result, analysis.project, route)
      setResult({ comparison: res.comparison, engine: describeEngine(res.engine) })
      notify('已完成对照验收')
    } catch (e) {
      setError(readable(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="compare-view"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        pick(e.dataTransfer.files)
      }}
      onPaste={(e) => {
        if (e.clipboardData?.files.length) {
          e.preventDefault()
          pick(e.clipboardData.files)
        }
      }}
    >
      <p className="caption">
        把用 AI 生成或自己重做的页面截图拖入这里，先用并排、滑块叠图和灰阶模式肉眼找走样，也可以让 AI
        指出偏差并生成返修提示词。
      </p>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = ''
        }}
      />
      {frames.length > 1 && (
        <label className="field">
          对照参考画面
          <select value={refId} onChange={(e) => setRefId(e.target.value)}>
            {frames.map((id, i) => (
              <option key={id} value={id}>
                {analysis.inputs[i] || `画面 ${i + 1}`}
              </option>
            ))}
          </select>
        </label>
      )}
      {!implUrl ? (
        <button type="button" className="dropzone compare-drop" onClick={() => fileRef.current?.click()}>
          <ImagePlus />
          <strong>选择或拖入你的实现稿截图</strong>
          <span>支持直接粘贴截图，PNG / JPG / WebP 均可</span>
        </button>
      ) : (
        <>
          <div className="compare-bar">
            <div className="prompt-switch" aria-label="对照方式">
              <button type="button" aria-pressed={mode === 'side'} onClick={() => setMode('side')}>
                <Columns2 />
                并排对照
              </button>
              <button type="button" aria-pressed={mode === 'slider'} onClick={() => setMode('slider')}>
                <SlidersHorizontal />
                滑动叠图
              </button>
            </div>
            <label className="compare-gray">
              <input type="checkbox" checked={gray} onChange={(e) => setGray(e.target.checked)} />
              <Eye />
              灰阶看层级
            </label>
            <button type="button" className="btn small" onClick={() => fileRef.current?.click()}>
              更换实现稿
            </button>
          </div>
          {mode === 'side' ? (
            <div className={'compare-side' + (gray ? ' gray' : '')}>
              <figure>
                <div className="compare-box">{refUrl ? <img src={refUrl} alt="参考原图" /> : <Loader />}</div>
                <figcaption>参考原图</figcaption>
              </figure>
              <figure>
                <div className="compare-box">
                  <img src={implUrl} alt="我的实现稿" />
                </div>
                <figcaption>我的实现稿</figcaption>
              </figure>
            </div>
          ) : (
            <div className={'compare-slider-wrap' + (gray ? ' gray' : '')}>
              <div className="compare-overlay-stage">
                {refUrl ? <img src={refUrl} alt="参考原图" className="compare-base" /> : <Loader />}
                <img
                  src={implUrl}
                  alt="我的实现稿"
                  className="compare-top"
                  style={{ clipPath: `inset(0 0 0 ${split}%)` }}
                />
                <span className="compare-divider" style={{ left: split + '%' }} aria-hidden="true" />
              </div>
              <label className="compare-range">
                <span>参考原图 {split}%</span>
                <input
                  type="range"
                  aria-label="叠图对比位置"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                />
                <span>实现稿 {100 - split}%</span>
              </label>
            </div>
          )}
          <div className="compare-actions">
            <button type="button" className="btn solid full" disabled={busy || !refUrl} onClick={runCompare}>
              {busy ? <Loader /> : <Sparkles />}
              {busy ? '正在对照原图找走样…' : 'AI 找走样并生成返修提示词'}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error msg" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="compare-report">
          <div className="engine-receipt">{result.engine}</div>
          <p className="lead">{result.comparison.verdict}</p>
          {!!result.comparison.matched.length && (
            <div className="compare-matched">
              <h4>
                <CheckCircle2 />
                做到位的地方
              </h4>
              <ul>
                {result.comparison.matched.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {!!result.comparison.drifts.length && (
            <div className="compare-drifts">
              <h4>
                <TriangleAlert />
                最明显的走样
              </h4>
              {result.comparison.drifts.map((d, i) => (
                <article key={i} className="drift-card">
                  <strong>
                    {String(i + 1).padStart(2, '0')} {d.issue}
                  </strong>
                  <p>{d.why}</p>
                  <p className="drift-fix">建议改法：{d.fix}</p>
                </article>
              ))}
            </div>
          )}
          {result.comparison.fixPrompt && (
            <section className="prompt-section">
              <div className="panel-title">
                <h3>返修提示词</h3>
                <CopyButton value={result.comparison.fixPrompt} notify={notify} primary>
                  复制返修提示词
                </CopyButton>
              </div>
              <p className="prompt">{result.comparison.fixPrompt}</p>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
