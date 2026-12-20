import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Scan } from 'lucide-react'
import { shot } from '../shared/db.ts'
import type { Analysis, FrameMeasurements as Frame } from '../shared/model.ts'
import { Loader, useObject } from './common.tsx'

type Box = Frame['boxes'][number]

const views = ['左上角', '右上角', '右下角', '左下角', '完整区域']
const format = (n: number) => String(Number(n.toFixed(1)))
const size = (w: number, h: number) => format(w) + ' × ' + format(h)
const percent = (n: number) => (n > 0 && n < 0.1 ? '< 0.1%' : format(n) + '%')

// Keep the shape and its outline in the same unscaled source coordinates.
function detailView(b: Box, view: number) {
  const { x, y, w, h, radius } = b
  const short = Math.min(w, h)
  if (view === 4) {
    const pad = short * 0.12
    return [x - pad, y - pad, w + 2 * pad, h + 2 * pad].join(' ')
  }
  const span = Math.max(10, Math.min(short * 0.88, Math.max(short * 0.12, (radius ?? short / 5) * 2.3)))
  const left = view === 0 || view === 3
  const top = view < 2
  return [
    x + (left ? -0.22 * span : w - 0.78 * span),
    y + (top ? -0.22 * span : h - 0.78 * span),
    span,
    span,
  ].join(' ')
}

function Evidence({
  frame,
  id,
  current,
  select,
}: {
  frame: Frame
  id?: string
  current: number
  select: (n: number) => void
}) {
  const { width, height, boxes } = frame
  const [image, setImage] = useState<Blob | null>()
  const url = useObject(image || undefined)
  const [view, setView] = useState(0)
  const [outline, setOutline] = useState(true)
  useEffect(() => {
    if (!id) return
    let live = true
    shot(id)
      .then((s) => {
        if (live) setImage(s.width === width && s.height === height ? s.blob : null)
      })
      .catch(() => {
        if (live) setImage(null)
      })
    return () => {
      live = false
    }
  }, [id, width, height])
  if (!id || image === null) return <p className="caption">未找到匹配的原图，以下保留分析时的估计值。</p>
  if (!url)
    return (
      <div className="measure-loading">
        <Loader />
      </div>
    )
  const b = boxes[current]
  return (
    <div className="measure-proof">
      <figure>
        <div className="measure-stage">
          <div
            className="measure-map"
            style={{ width: 'min(100cqw, ' + (width / height) * 100 + 'cqh)', aspectRatio: width / height }}
          >
            <img src={url} alt="原图位置，点选框切换区域" onError={() => setImage(null)} />
            {boxes.map((obj, i) => (
              <button
                type="button"
                key={i}
                tabIndex={-1}
                aria-label={'定位区域 ' + (i + 1)}
                aria-pressed={current === i}
                title={'区域 ' + (i + 1) + ' · ' + size(obj.w, obj.h) + ' px'}
                onClick={() => select(i)}
                style={{
                  left: (obj.x / width) * 100 + '%',
                  top: (obj.y / height) * 100 + '%',
                  width: (obj.w / width) * 100 + '%',
                  height: (obj.h / height) * 100 + '%',
                }}
              />
            ))}
          </div>
        </div>
        <figcaption>原图位置 · 点框切换</figcaption>
      </figure>
      <figure>
        <div className="measure-stage">
          <svg
            className="measure-zoom"
            viewBox={detailView(b, view)}
            role="img"
            aria-label={'区域 ' + (current + 1) + ' · ' + views[view]}
          >
            <image href={url} width={width} height={height} />
            {outline && b.radius != null && (
              <g fill="none">
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx={b.radius}
                  stroke="#151515"
                  strokeOpacity=".8"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx={b.radius}
                  stroke="white"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )}
          </svg>
        </div>
        <figcaption>
          <select aria-label="查看局部" value={view} onChange={(e) => setView(Number(e.target.value))}>
            {views.map((v, k) => (
              <option value={k} key={v}>
                {v}
              </option>
            ))}
          </select>
          {b.radius != null && (
            <button
              type="button"
              aria-pressed={outline}
              onClick={() => setOutline(!outline)}
              title="对照估算的圆弧与原图边缘"
            >
              <Scan />
              轮廓
            </button>
          )}
        </figcaption>
      </figure>
    </div>
  )
}

function Inspector({ frame, id }: { frame: Frame; id?: string }) {
  const [current, select] = useState(0)
  const { boxes } = frame
  const b = boxes[current]
  if (!b) return <p className="caption">这张图没有识别出边界清晰的平涂区域，无法可靠估算圆角。</p>
  const ratio = b.radius == null ? null : (b.radius / Math.min(b.w, b.h)) * 100
  return (
    <>
      <div className="measure-pick">
        <i style={{ backgroundColor: b.hex }} />
        <select aria-label="选择量测区域" value={current} onChange={(e) => select(Number(e.target.value))}>
          {boxes.map((a, i) => (
            <option value={i} key={i}>
              区域 {i + 1}　{size(a.w, a.h)} px
            </option>
          ))}
        </select>
        <button type="button" aria-label="上一区域" disabled={!current} onClick={() => select(current - 1)}>
          <ChevronLeft />
        </button>
        <button
          type="button"
          aria-label="下一区域"
          disabled={current === boxes.length - 1}
          onClick={() => select(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <Evidence {...{ frame, id, current, select }} />
      <dl className="measure-stats" aria-live="polite">
        <div>
          <dt>区域取色</dt>
          <dd>{b.hex}</dd>
        </div>
        <div>
          <dt>圆角半径</dt>
          <dd>{b.radius == null ? '未测出' : '≈ ' + format(b.radius) + ' px'}</dd>
        </div>
        <div>
          <dt>半径 / 短边</dt>
          <dd>{ratio == null ? '—' : percent(ratio)}</dd>
        </div>
        <div>
          <dt>可信度</dt>
          <dd>{b.confidence}</dd>
        </div>
      </dl>
      <p className="caption">
        {b.radius == null
          ? '边缘不够清晰或各角差异较大，无法可靠估计半径。可切换四个角逐一查看。'
          : '识别范围可能有偏差。虚线按估算半径画出圆弧，可与原图对照，实际曲率仍需核对。'}
      </p>
    </>
  )
}

function Colors({ swatches }: Pick<Frame, 'swatches'>) {
  const [status, setStatus] = useState('')
  if (!swatches?.length) return null
  return (
    <div className="measure-colors">
      <h3>整图色彩占比</h3>
      <p className="caption">含展板和背景。合并相近色估算，斜纹代表其余颜色。点选色值可复制。</p>
      <div className="measure-ribbon" aria-hidden="true">
        {swatches.map(({ hex, share }, i) => (
          <span key={i} style={{ backgroundColor: hex, width: share + '%' }} />
        ))}
      </div>
      <div className="measure-swatches">
        {swatches.map(({ hex, share }, i) => (
          <button
            type="button"
            key={i}
            aria-label={'复制 ' + hex + '，占比 ' + percent(share)}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(hex)
                setStatus('已复制 ' + hex)
              } catch {
                setStatus('复制失败，请手动复制 ' + hex)
              }
            }}
          >
            <i style={{ backgroundColor: hex }} />
            {hex}
            <span>{percent(share)}</span>
          </button>
        ))}
      </div>
      <div className="caption" role="status">
        {status}
      </div>
    </div>
  )
}

function Frames({ analysis }: { analysis: Analysis }) {
  const [index, setIndex] = useState(0)
  const frames = analysis.measures
  const frame = frames?.[index]
  if (!frames?.length) return <p className="caption">这份报告没有量测数据。使用深度分析可重新提取。</p>
  return (
    <div className="measurements">
      {frames.length > 1 && (
        <select
          className="measure-frame"
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          aria-label="选择量测画面"
        >
          {frames.map((_, i) => (
            <option key={i} value={i}>
              图 {i + 1}　{analysis.inputs[i]}
            </option>
          ))}
        </select>
      )}
      {frame && frame.width > 0 && frame.height > 0 && Array.isArray(frame.boxes) ? (
        <div key={index}>
          <div className="panel-title">
            <h3>识别区域 · {frame.boxes.length}</h3>
            <span>原图 {size(frame.width, frame.height)} px</span>
          </div>
          <Inspector frame={frame} id={analysis.frameIds?.[index]} />
          <Colors swatches={frame.swatches} />
        </div>
      ) : (
        <p className="caption">当前画面缺少量测数据。</p>
      )}
    </div>
  )
}

export function Measurements({ analysis }: { analysis: Analysis }) {
  return <Frames key={analysis.created} analysis={analysis} />
}
