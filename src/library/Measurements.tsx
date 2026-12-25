import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  Copy,
  CornerUpLeft,
  Maximize2,
  Pipette,
  Plus,
  Ruler,
  Trash2,
  X,
} from 'lucide-react'
import { shot } from '../shared/db.ts'
import {
  clampPoint,
  colorHistogram,
  contrastRatio,
  formatInspectorSummary,
  guideSpacings,
  measureSegment,
  samplePixel,
  snapPoint,
  wcagRating,
  type Point,
  type SampledColor,
} from '../shared/measure.ts'
import type { Analysis, FrameMeasurements, Notice } from '../shared/model.ts'
import { Loader, useObject } from './common.tsx'

type ToolMode = 'ruler' | 'eyedropper' | 'corner'
type GridPreset = 'none' | 'thirds' | 'golden' | 'columns12' | 'center' | 'grid8'
type ZoomMode = 'fit' | 1 | 2 | 4
type CornerDir = 'tl' | 'tr' | 'br' | 'bl'

type RulerEntry = { id: number; start: Point; end: Point }
type SwatchItem = { hex: string; share: number }

const fmt = (n: number) => String(Number(n.toFixed(1)))
const percent = (n: number) => (n > 0 && n < 0.1 ? '< 0.1%' : fmt(n) + '%')

const GRID_LABELS: { value: GridPreset; label: string }[] = [
  { value: 'none', label: '无网格' },
  { value: 'thirds', label: '三分法' },
  { value: 'golden', label: '黄金分割' },
  { value: 'columns12', label: '12 列栅格' },
  { value: 'center', label: '中心十字' },
  { value: 'grid8', label: '8px 网格' },
]

const CORNER_DIRS: { value: CornerDir; label: string }[] = [
  { value: 'tl', label: '左上' },
  { value: 'tr', label: '右上' },
  { value: 'br', label: '右下' },
  { value: 'bl', label: '左下' },
]

function useFramePixels(frameId?: string, precomputed?: FrameMeasurements) {
  const [blob, setBlob] = useState<Blob | null>()
  const [decoded, setDecoded] = useState<{
    width: number
    height: number
    pixels: Uint8ClampedArray
    swatches: SwatchItem[]
  } | null>(null)
  const url = useObject(blob || undefined)

  useEffect(() => {
    setBlob(undefined)
    setDecoded(null)
    if (!frameId) {
      setBlob(null)
      return
    }
    let live = true
    shot(frameId)
      .then((s) => {
        if (live) setBlob(s.blob)
      })
      .catch(() => {
        if (live) setBlob(null)
      })
    return () => {
      live = false
    }
  }, [frameId])

  useEffect(() => {
    if (!url) return
    let live = true
    const img = new Image()
    img.onload = () => {
      if (!live) return
      const w = img.naturalWidth
      const h = img.naturalHeight
      if (!w || !h) {
        setBlob(null)
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0)
      const data = ctx.getImageData(0, 0, w, h).data
      const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
      const swatches =
        precomputed?.swatches?.length && precomputed.width === w && precomputed.height === h
          ? precomputed.swatches
          : colorHistogram(pixels, w, h)
      setDecoded({ width: w, height: h, pixels, swatches })
    }
    img.onerror = () => {
      if (live) setBlob(null)
    }
    img.src = url
    return () => {
      live = false
    }
  }, [url, precomputed])

  return {
    missing: !frameId || blob === null,
    loading: !decoded && blob !== null,
    url,
    ...decoded,
  }
}

function nextGuidePosition(existing: number[], total: number): number {
  const sorted = [...new Set(existing.map((n) => Math.round(n)).filter((n) => n > 0 && n < total))].sort(
    (a, b) => a - b,
  )
  if (!sorted.length) return Math.max(1, Math.round(total / 2))
  const edges = [0, ...sorted, total]
  let bestStart = 0
  let bestEnd = total
  for (let i = 0; i < edges.length - 1; i++) {
    if (edges[i + 1] - edges[i] > bestEnd - bestStart) {
      bestStart = edges[i]
      bestEnd = edges[i + 1]
    }
  }
  return Math.max(1, Math.min(total - 1, Math.round((bestStart + bestEnd) / 2)))
}

function GridLayer({
  preset,
  width,
  height,
  dpr,
  zoom,
}: {
  preset: GridPreset
  width: number
  height: number
  dpr: number
  zoom: ZoomMode
}) {
  if (preset === 'none') return null
  if (preset === 'thirds' || preset === 'golden') {
    const ratios = preset === 'thirds' ? [1 / 3, 2 / 3] : [0.381966, 0.618034]
    return (
      <g className="inspect-grid-lines">
        {ratios.flatMap((r, idx) => [
          <line
            key={'v0-' + idx}
            x1={width * r}
            y1={0}
            x2={width * r}
            y2={height}
            stroke="#11111188"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />,
          <line
            key={'v1-' + idx}
            x1={width * r}
            y1={0}
            x2={width * r}
            y2={height}
            stroke="#ffffffcc"
            strokeWidth="1"
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />,
          <line
            key={'h0-' + idx}
            x1={0}
            y1={height * r}
            x2={width}
            y2={height * r}
            stroke="#11111188"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />,
          <line
            key={'h1-' + idx}
            x1={0}
            y1={height * r}
            x2={width}
            y2={height * r}
            stroke="#ffffffcc"
            strokeWidth="1"
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />,
        ])}
      </g>
    )
  }
  if (preset === 'center') {
    const mx = width / 2
    const my = height / 2
    const padX = width * 0.04
    const padY = height * 0.04
    return (
      <g className="inspect-grid-lines">
        <rect
          x={padX}
          y={padY}
          width={width - padX * 2}
          height={height - padY * 2}
          fill="none"
          stroke="#ffffffaa"
          strokeWidth="1"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={mx}
          y1={0}
          x2={mx}
          y2={height}
          stroke="#11111199"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={mx}
          y1={0}
          x2={mx}
          y2={height}
          stroke="#ff6b45"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={0}
          y1={my}
          x2={width}
          y2={my}
          stroke="#11111199"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={0}
          y1={my}
          x2={width}
          y2={my}
          stroke="#ff6b45"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    )
  }
  if (preset === 'columns12') {
    const cols = 12
    const margin = width * 0.04
    const gutter = width * 0.015
    const colW = (width - margin * 2 - gutter * (cols - 1)) / cols
    if (colW <= 1) return null
    return (
      <g>
        {Array.from({ length: cols }, (_, i) => {
          const x = margin + i * (colW + gutter)
          return (
            <rect
              key={i}
              x={x}
              y={0}
              width={colW}
              height={height}
              fill="#ff58281c"
              stroke="#ff582855"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
      </g>
    )
  }
  // 8px pixel grid (multiplied by DPR; coarsened in fit mode for high-res images so lines remain distinct)
  let step = 8 * dpr
  if (zoom === 'fit') {
    while (Math.max(width, height) / step > 96) step *= 2
  }
  const patId = `inspect-grid-${width}-${height}-${step}`
  return (
    <g>
      <defs>
        <pattern id={patId} width={step} height={step} patternUnits="userSpaceOnUse">
          <path
            d={`M ${step} 0 L 0 0 0 ${step}`}
            fill="none"
            stroke="#ffffff3d"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M ${step} 0 L 0 0 0 ${step}`}
            fill="none"
            stroke="#00000028"
            strokeWidth="1"
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
          />
        </pattern>
      </defs>
      <rect width={width} height={height} fill={`url(#${patId})`} />
    </g>
  )
}

function cornerGeometry(cx: number, cy: number, radius: number, dir: CornerDir) {
  const sx = dir === 'tl' || dir === 'bl' ? 1 : -1
  const sy = dir === 'tl' || dir === 'tr' ? 1 : -1
  const r = Math.max(0, radius)
  // Arc starts on the horizontal edge at (cx + sx*r, cy) and ends on the vertical edge at (cx, cy + sy*r)
  const xStart = cx + sx * r
  const yStart = cy
  const xEnd = cx
  const yEnd = cy + sy * r
  const sweep = (sx === 1 && sy === 1) || (sx === -1 && sy === -1) ? 0 : 1
  const arm = Math.max(24, r * 1.35)
  const cornerLines = `M ${cx + sx * arm} ${cy} L ${cx} ${cy} L ${cx} ${cy + sy * arm}`
  const arcPath = r > 0 ? `M ${xStart} ${yStart} A ${r} ${r} 0 0 ${sweep} ${xEnd} ${yEnd}` : ''
  return { sx, sy, cornerLines, arcPath }
}

function Loupe({
  pixels,
  width,
  height,
  sample,
}: {
  pixels: Uint8ClampedArray
  width: number
  height: number
  sample?: SampledColor
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !sample) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const size = 9
    const half = 4
    const img = ctx.createImageData(size, size)
    for (let dy = -half; dy <= half; dy++) {
      for (let dx = -half; dx <= half; dx++) {
        const px = sample.x + dx
        const py = sample.y + dy
        const dst = ((dy + half) * size + (dx + half)) * 4
        if (px < 0 || py < 0 || px >= width || py >= height) {
          img.data[dst] = 28
          img.data[dst + 1] = 28
          img.data[dst + 2] = 28
          img.data[dst + 3] = 255
        } else {
          const src = (py * width + px) * 4
          img.data[dst] = pixels[src]
          img.data[dst + 1] = pixels[src + 1]
          img.data[dst + 2] = pixels[src + 2]
          img.data[dst + 3] = pixels[src + 3]
        }
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [pixels, width, height, sample])

  return (
    <div className="inspect-loupe-box">
      <canvas ref={ref} width={9} height={9} className="inspect-loupe" aria-hidden="true" />
      <span className="inspect-loupe-center" aria-hidden="true" />
    </div>
  )
}

export function Colors({ swatches, notify }: { swatches?: SwatchItem[]; notify?: Notice }) {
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
                notify?.('已复制 ' + hex)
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
      {status && (
        <div className="caption" role="status">
          {status}
        </div>
      )}
    </div>
  )
}

export function ImageInspector({
  frameId,
  precomputed,
  layout = 'inline',
  notify,
  onExpand,
}: {
  frameId?: string
  precomputed?: FrameMeasurements
  layout?: 'inline' | 'modal'
  notify?: Notice
  onExpand?: (frameId: string) => void
}) {
  const { missing, loading, url, width, height, pixels, swatches } = useFramePixels(frameId, precomputed)
  const [tool, setTool] = useState<ToolMode>('ruler')
  const [grid, setGrid] = useState<GridPreset>('none')
  const [zoom, setZoom] = useState<ZoomMode>('fit')
  const [dpr, setDpr] = useState<1 | 2 | 3>(1)

  const [rulers, setRulers] = useState<RulerEntry[]>([])
  const [selectedRuler, setSelectedRuler] = useState(-1)
  const [draftRuler, setDraftRuler] = useState<{ start: Point; end: Point } | null>(null)
  const nextId = useRef(1)

  const [hGuides, setHGuides] = useState<number[]>([])
  const [vGuides, setVGuides] = useState<number[]>([])
  const dragGuide = useRef<{ axis: 'h' | 'v'; index: number } | null>(null)

  const [hoverSample, setHoverSample] = useState<SampledColor>()
  const [slot, setSlot] = useState<'fg' | 'bg'>('fg')
  const [fgPick, setFgPick] = useState<SampledColor>()
  const [bgPick, setBgPick] = useState<SampledColor>()
  const [recentColors, setRecentColors] = useState<string[]>([])

  const [corner, setCorner] = useState<{ x: number; y: number; radius: number; dir: CornerDir }>({
    x: 40,
    y: 40,
    radius: 16,
    dir: 'tl',
  })
  const draggingCanvas = useRef(false)
  const canvasRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setRulers([])
    setSelectedRuler(-1)
    setDraftRuler(null)
    setHGuides([])
    setVGuides([])
    setHoverSample(undefined)
    setFgPick(undefined)
    setBgPick(undefined)
    setSlot('fg')
  }, [frameId])

  useEffect(() => {
    if (!width || !height) return
    setCorner((c) => ({
      ...c,
      x: Math.round(width * 0.14),
      y: Math.round(height * 0.14),
      radius: Math.min(20, Math.max(8, Math.floor(Math.min(width, height) * 0.04))),
    }))
  }, [frameId, width, height])

  function toImagePoint(clientX: number, clientY: number): Point {
    const el = canvasRef.current
    if (!el || !width || !height) return { x: 0, y: 0 }
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return { x: 0, y: 0 }
    return clampPoint(
      {
        x: ((clientX - rect.left) / rect.width) * width,
        y: ((clientY - rect.top) / rect.height) * height,
      },
      width,
      height,
    )
  }

  function applySample(sample: SampledColor) {
    setRecentColors((prev) => [sample.hex, ...prev.filter((c) => c !== sample.hex)].slice(0, 8))
    if (slot === 'fg') {
      setFgPick(sample)
      if (!bgPick) setSlot('bg')
    } else {
      setBgPick(sample)
    }
  }

  function copyValue(val: string, label?: string) {
    navigator.clipboard
      ?.writeText(val)
      .then(() => notify?.('已复制 ' + (label || val)))
      .catch(() => notify?.(val))
  }

  const activeRulerSpec = useMemo(() => {
    if (!width || !height) return null
    if (draftRuler) return measureSegment(draftRuler.start, draftRuler.end, width, height, dpr)
    const entry = rulers[selectedRuler] ?? rulers.at(-1)
    return entry ? measureSegment(entry.start, entry.end, width, height, dpr) : null
  }, [draftRuler, rulers, selectedRuler, width, height, dpr])

  const hSpacings = useMemo(() => (height ? guideSpacings(hGuides, height, dpr) : []), [hGuides, height, dpr])
  const vSpacings = useMemo(() => (width ? guideSpacings(vGuides, width, dpr) : []), [vGuides, width, dpr])

  const contrast = useMemo(() => {
    if (!fgPick || !bgPick) return null
    const ratio = contrastRatio(fgPick.hex, bgPick.hex)
    return { ratio, ...wcagRating(ratio) }
  }, [fgPick, bgPick])

  if (missing) {
    return (
      <div className="measurements">
        <p className="caption">未找到匹配的原图，无法开启交互检查。</p>
        <Colors swatches={precomputed?.swatches} notify={notify} />
      </div>
    )
  }

  if (loading || !url || !width || !height || !pixels) {
    return (
      <div className="measure-loading">
        <Loader />
      </div>
    )
  }

  const maxCornerRadius = Math.max(1, Math.min(240, Math.floor(Math.min(width, height) / 2)))
  const clampedCornerR = Math.min(corner.radius, maxCornerRadius)
  const { cornerLines, arcPath } = cornerGeometry(corner.x, corner.y, clampedCornerR, corner.dir)
  const cornerViewSpan = Math.max(32, Math.min(Math.min(width, height), Math.max(48, clampedCornerR * 2.8)))
  const cornerViewBox = [
    Math.max(
      0,
      Math.min(
        width - cornerViewSpan,
        corner.x - cornerViewSpan * (corner.dir === 'tl' || corner.dir === 'bl' ? 0.25 : 0.75),
      ),
    ),
    Math.max(
      0,
      Math.min(
        height - cornerViewSpan,
        corner.y - cornerViewSpan * (corner.dir === 'tl' || corner.dir === 'tr' ? 0.25 : 0.75),
      ),
    ),
    cornerViewSpan,
    cornerViewSpan,
  ].join(' ')

  const zoomedStyle =
    zoom === 'fit'
      ? {
          width: `min(100cqw, ${(width / height) * 100}cqh)`,
          height: `min(100cqh, ${(height / width) * 100}cqw)`,
          aspectRatio: width / height,
        }
      : {
          width: width * zoom + 'px',
          height: height * zoom + 'px',
        }

  const activeSample = hoverSample || (slot === 'fg' ? fgPick || bgPick : bgPick || fgPick)

  const summaryText = formatInspectorSummary({
    width,
    height,
    dpr,
    rulers: rulers.map((r) => measureSegment(r.start, r.end, width, height, dpr)),
    hGuides,
    vGuides,
    fgHex: fgPick?.hex,
    bgHex: bgPick?.hex,
  })

  const dimLabel = (px: number) => (dpr === 1 ? `${fmt(px)} px` : `${fmt(px / dpr)} dp (${fmt(px)}px)`)

  const detailPanel = (
    <div className="inspect-panel">
      {tool === 'ruler' && (
        <div className="inspect-section">
          {activeRulerSpec ? (
            <dl className="measure-stats" aria-live="polite">
              <div>
                <dt>{dpr === 1 ? '宽 × 高' : `逻辑宽 × 高 (${dpr}×)`}</dt>
                <dd>
                  {dpr === 1
                    ? `${activeRulerSpec.width} × ${activeRulerSpec.height} px`
                    : `${fmt(activeRulerSpec.scaledWidth)} × ${fmt(activeRulerSpec.scaledHeight)} (${activeRulerSpec.width}×${activeRulerSpec.height})`}
                </dd>
              </div>
              <div>
                <dt>占整图比例</dt>
                <dd>
                  宽 {fmt(activeRulerSpec.widthPct)}% · 高 {fmt(activeRulerSpec.heightPct)}%
                </dd>
              </div>
              <div>
                <dt>斜距 / 比例</dt>
                <dd>
                  {fmt(dpr === 1 ? activeRulerSpec.distance : activeRulerSpec.scaledDistance)} px
                  {activeRulerSpec.aspectRatio ? ` · ${activeRulerSpec.aspectRatio}` : ''}
                </dd>
              </div>
              <div>
                <dt>起止坐标</dt>
                <dd>
                  ({activeRulerSpec.x1},{activeRulerSpec.y1}) → ({activeRulerSpec.x2},{activeRulerSpec.y2})
                </dd>
              </div>
            </dl>
          ) : (
            <p className="caption">
              在原图上按住并拖动即可拉线量距（按住 Shift 可锁定水平、垂直或 1:1 正方形）。
            </p>
          )}
          <div className="inspect-actions-row">
            <button
              type="button"
              className="btn small"
              disabled={!rulers.length && !hGuides.length && !vGuides.length && !(fgPick && bgPick)}
              onClick={() => copyValue(summaryText, '量测摘要')}
            >
              <Copy />
              复制量测摘要
            </button>
            {!!rulers.length && (
              <button
                type="button"
                className="plain small"
                onClick={() => {
                  setRulers([])
                  setSelectedRuler(-1)
                }}
              >
                <Trash2 />
                清空标尺 ({rulers.length})
              </button>
            )}
          </div>
          {!!rulers.length && (
            <ul className="inspect-list" aria-label="已固定标尺列表">
              {rulers.map((r, i) => {
                const seg = measureSegment(r.start, r.end, width, height, dpr)
                const active = i === selectedRuler
                return (
                  <li key={r.id} className={active ? 'active' : ''}>
                    <button type="button" className="inspect-list-pick" onClick={() => setSelectedRuler(i)}>
                      <strong>#{i + 1}</strong>
                      <span>
                        {dpr === 1
                          ? `${seg.width} × ${seg.height} px`
                          : `${fmt(seg.scaledWidth)} × ${fmt(seg.scaledHeight)} (${seg.width}×${seg.height})`}
                      </span>
                      <small>
                        {fmt(seg.widthPct)}% × {fmt(seg.heightPct)}%
                      </small>
                    </button>
                    <button
                      type="button"
                      className="inspect-list-del"
                      aria-label={`删除标尺 ${i + 1}`}
                      onClick={() => {
                        const next = rulers.filter((item) => item.id !== r.id)
                        setRulers(next)
                        setSelectedRuler(next.length ? Math.min(i, next.length - 1) : -1)
                      }}
                    >
                      <X />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {tool === 'eyedropper' && (
        <div className="inspect-section">
          <div className="inspect-eyedropper-head">
            <Loupe pixels={pixels} width={width} height={height} sample={activeSample} />
            {activeSample ? (
              <div className="inspect-sample-meta">
                <div className="inspect-sample-hex">
                  <i style={{ backgroundColor: activeSample.hex }} />
                  <strong>{activeSample.hex}</strong>
                  <button type="button" className="btn small" onClick={() => copyValue(activeSample.hex)}>
                    <Copy />
                    复制 HEX
                  </button>
                </div>
                <div className="inspect-sample-values">
                  <span>{activeSample.rgbText}</span>
                  <span>{activeSample.hslText}</span>
                  <span>
                    坐标 ({activeSample.x}, {activeSample.y})
                  </span>
                </div>
              </div>
            ) : (
              <p className="caption">
                移动或点击画面采样任意像素色值，连点两处即可核对 WCAG 文字与背景对比度。
              </p>
            )}
          </div>

          <div className="inspect-contrast-box">
            <div className="inspect-contrast-slots">
              <button
                type="button"
                className={'inspect-slot' + (slot === 'fg' ? ' active' : '')}
                aria-pressed={slot === 'fg'}
                onClick={() => setSlot('fg')}
              >
                <i style={{ backgroundColor: fgPick?.hex || 'transparent' }} />
                <span>
                  <small>前景色 (FG)</small>
                  <strong>{fgPick?.hex || '点击画面选取'}</strong>
                </span>
              </button>
              <button
                type="button"
                className="icon inspect-swap"
                aria-label="互换前景色与背景色"
                title="互换前景色与背景色"
                disabled={!fgPick && !bgPick}
                onClick={() => {
                  const prevFg = fgPick
                  setFgPick(bgPick)
                  setBgPick(prevFg)
                }}
              >
                <ArrowLeftRight />
              </button>
              <button
                type="button"
                className={'inspect-slot' + (slot === 'bg' ? ' active' : '')}
                aria-pressed={slot === 'bg'}
                onClick={() => setSlot('bg')}
              >
                <i style={{ backgroundColor: bgPick?.hex || 'transparent' }} />
                <span>
                  <small>背景色 (BG)</small>
                  <strong>{bgPick?.hex || '点击画面选取'}</strong>
                </span>
              </button>
            </div>

            {contrast && fgPick && bgPick && (
              <div className="inspect-contrast-result">
                <div
                  className="inspect-contrast-preview"
                  style={{ color: fgPick.hex, backgroundColor: bgPick.hex }}
                >
                  <span>Aa 正文示例</span>
                  <strong>Aa 大字标题</strong>
                </div>
                <div className="inspect-contrast-metrics">
                  <div className="inspect-ratio-num">
                    <small>WCAG 2.1 对比度</small>
                    <strong>{contrast.ratio.toFixed(2)} : 1</strong>
                  </div>
                  <div className="inspect-badges">
                    <span className={contrast.aaNormal ? 'pass' : 'fail'}>
                      {contrast.aaNormal ? <Check /> : <X />}
                      AA 正文 ≥4.5
                    </span>
                    <span className={contrast.aaLarge ? 'pass' : 'fail'}>
                      {contrast.aaLarge ? <Check /> : <X />}
                      AA 大字 ≥3.0
                    </span>
                    <span className={contrast.aaaNormal ? 'pass' : 'fail'}>
                      {contrast.aaaNormal ? <Check /> : <X />}
                      AAA 正文 ≥7.0
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!!recentColors.length && (
            <div className="inspect-recent">
              <span className="caption">最近取样（点击复制）：</span>
              <div className="inspect-recent-row">
                {recentColors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="inspect-recent-chip"
                    onClick={() => copyValue(c)}
                    title={'复制 ' + c}
                  >
                    <i style={{ backgroundColor: c }} />
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tool === 'corner' && (
        <div
          className="inspect-section inspect-corner-panel"
          tabIndex={0}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 5 : 1
            if (e.key === 'ArrowLeft') {
              e.preventDefault()
              setCorner((c) => ({ ...c, x: Math.max(0, c.x - step) }))
            } else if (e.key === 'ArrowRight') {
              e.preventDefault()
              setCorner((c) => ({ ...c, x: Math.min(width, c.x + step) }))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setCorner((c) => ({ ...c, y: Math.max(0, c.y - step) }))
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              setCorner((c) => ({ ...c, y: Math.min(height, c.y + step) }))
            }
          }}
        >
          <div className="inspect-corner-layout">
            <svg
              className="inspect-corner-zoom"
              viewBox={cornerViewBox}
              role="img"
              aria-label="圆角贴合局部放大"
            >
              <image href={url} width={width} height={height} />
              <path
                d={cornerLines}
                fill="none"
                stroke="#151515aa"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={cornerLines}
                fill="none"
                stroke="#ffffffcc"
                strokeWidth="1"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              {arcPath && (
                <>
                  <path
                    d={arcPath}
                    fill="none"
                    stroke="#151515cc"
                    strokeWidth="3.2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={arcPath}
                    fill="none"
                    stroke="#ff6b45"
                    strokeWidth="1.8"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
              <circle
                cx={corner.x}
                cy={corner.y}
                r="3"
                fill="#ff6b45"
                stroke="#fff"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="inspect-corner-controls">
              <div className="inspect-dir-group" role="group" aria-label="角方向">
                {CORNER_DIRS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={corner.dir === d.value}
                    onClick={() => setCorner((c) => ({ ...c, dir: d.value }))}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <label className="inspect-radius-field">
                <span>
                  贴合半径：
                  <strong>
                    {dpr === 1
                      ? `${clampedCornerR} px`
                      : `${fmt(clampedCornerR / dpr)} dp (${clampedCornerR} px)`}
                  </strong>
                </span>
                <div className="inspect-radius-inputs">
                  <input
                    type="range"
                    aria-label="圆角半径滑块"
                    min={0}
                    max={maxCornerRadius}
                    value={clampedCornerR}
                    onChange={(e) => setCorner((c) => ({ ...c, radius: Number(e.target.value) }))}
                  />
                  <input
                    type="number"
                    aria-label="圆角半径像素"
                    min={0}
                    max={maxCornerRadius}
                    value={clampedCornerR}
                    onChange={(e) =>
                      setCorner((c) => ({
                        ...c,
                        radius: Math.max(0, Math.min(maxCornerRadius, Math.round(Number(e.target.value) || 0))),
                      }))
                    }
                  />
                </div>
              </label>
              <span className="caption">
                顶点坐标 ({corner.x}, {corner.y}) · 点击原图可移动贴合点，方向键微调 1px。
              </span>
            </div>
          </div>
          <p className="caption">
            手动贴合适用于任意表面（渐变、毛玻璃、图片、阴影）；截图无法确认设计软件的平滑圆角参数，仅供参考。
          </p>
        </div>
      )}

      {(!!hGuides.length || !!vGuides.length) && (
        <div className="inspect-guides-panel">
          <div className="panel-title">
            <h4>参考线与分段间距</h4>
            <button
              type="button"
              className="plain small"
              onClick={() => {
                setHGuides([])
                setVGuides([])
              }}
            >
              清空参考线
            </button>
          </div>
          {!!vGuides.length && (
            <div className="inspect-guide-row">
              <span className="inspect-guide-axis">垂直 (X)</span>
              <div className="inspect-guide-chips">
                {vGuides.map((x, i) => (
                  <button
                    key={'v-' + i}
                    type="button"
                    className="inspect-guide-chip"
                    onClick={() => setVGuides((prev) => prev.filter((_, idx) => idx !== i))}
                    title="点击移除此参考线"
                  >
                    X {Math.round(x)}px <X />
                  </button>
                ))}
              </div>
              <small className="caption">
                间距：{vSpacings.map((g) => `${dimLabel(g.px)} (${fmt(g.pct)}%)`).join(' · ')}
              </small>
            </div>
          )}
          {!!hGuides.length && (
            <div className="inspect-guide-row">
              <span className="inspect-guide-axis">水平 (Y)</span>
              <div className="inspect-guide-chips">
                {hGuides.map((y, i) => (
                  <button
                    key={'h-' + i}
                    type="button"
                    className="inspect-guide-chip"
                    onClick={() => setHGuides((prev) => prev.filter((_, idx) => idx !== i))}
                    title="点击移除此参考线"
                  >
                    Y {Math.round(y)}px <X />
                  </button>
                ))}
              </div>
              <small className="caption">
                间距：{hSpacings.map((g) => `${dimLabel(g.px)} (${fmt(g.pct)}%)`).join(' · ')}
              </small>
            </div>
          )}
        </div>
      )}

      <Colors swatches={swatches} notify={notify} />
    </div>
  )

  return (
    <div className={'measurements inspect-root ' + (layout === 'modal' ? 'inspect-modal-body' : '')}>
      <div className="inspect-workspace">
        <div className="inspect-toolbar">
          <div className="inspect-tool-switch" role="group" aria-label="检查工具">
            <button type="button" aria-pressed={tool === 'ruler'} onClick={() => setTool('ruler')}>
              <Ruler />
              标尺
            </button>
            <button type="button" aria-pressed={tool === 'eyedropper'} onClick={() => setTool('eyedropper')}>
              <Pipette />
              吸管
            </button>
            <button type="button" aria-pressed={tool === 'corner'} onClick={() => setTool('corner')}>
              <CornerUpLeft />
              圆角
            </button>
          </div>
          <div className="inspect-view-controls">
            <select aria-label="网格叠加" value={grid} onChange={(e) => setGrid(e.target.value as GridPreset)}>
              {GRID_LABELS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="inspect-ctrl-btn"
              aria-label="添加水平参考线"
              title="添加水平参考线（可在画布中拖动，双击删除）"
              onClick={() => setHGuides((prev) => [...prev, nextGuidePosition(prev, height)])}
            >
              <Plus />
              横线
            </button>
            <button
              type="button"
              className="inspect-ctrl-btn"
              aria-label="添加垂直参考线"
              title="添加垂直参考线（可在画布中拖动，双击删除）"
              onClick={() => setVGuides((prev) => [...prev, nextGuidePosition(prev, width)])}
            >
              <Plus />
              竖线
            </button>
            <select
              aria-label="画布缩放"
              value={String(zoom)}
              onChange={(e) =>
                setZoom(e.target.value === 'fit' ? 'fit' : (Number(e.target.value) as 1 | 2 | 4))
              }
            >
              <option value="fit">适应</option>
              <option value="1">100%</option>
              <option value="2">200%</option>
              <option value="4">400%</option>
            </select>
            <select
              aria-label="设计倍率"
              value={String(dpr)}
              onChange={(e) => setDpr(Number(e.target.value) as 1 | 2 | 3)}
            >
              <option value="1">1× 原图</option>
              <option value="2">2× Retina</option>
              <option value="3">3×</option>
            </select>
            {layout === 'inline' && onExpand && frameId && (
              <button
                type="button"
                className="inspect-ctrl-btn"
                aria-label="大画布检查"
                title="在独立大窗口中精细检查"
                onClick={() => onExpand(frameId)}
              >
                <Maximize2 />
                大画布
              </button>
            )}
          </div>
        </div>

        <div className={'inspect-stage ' + (zoom === 'fit' ? 'fit' : 'zoomed')}>
          <div
            ref={canvasRef}
            className={'inspect-canvas tool-' + tool + (zoom !== 'fit' && zoom >= 2 ? ' pixelated' : '')}
            style={zoomedStyle}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              draggingCanvas.current = true
              const pt = toImagePoint(e.clientX, e.clientY)
              if (tool === 'ruler') {
                setDraftRuler({ start: pt, end: pt })
              } else if (tool === 'eyedropper') {
                const sample = samplePixel(pixels, width, height, pt.x, pt.y)
                setHoverSample(sample)
                applySample(sample)
              } else {
                setCorner((c) => ({ ...c, x: pt.x, y: pt.y }))
              }
            }}
            onPointerMove={(e) => {
              const pt = toImagePoint(e.clientX, e.clientY)
              if (pixels) {
                const sample = samplePixel(pixels, width, height, pt.x, pt.y)
                setHoverSample(sample)
                if (draggingCanvas.current && tool === 'eyedropper') applySample(sample)
              }
              if (dragGuide.current) {
                const { axis, index } = dragGuide.current
                if (axis === 'h') {
                  const y = Math.max(1, Math.min(height - 1, pt.y))
                  setHGuides((prev) => prev.map((v, idx) => (idx === index ? y : v)))
                } else {
                  const x = Math.max(1, Math.min(width - 1, pt.x))
                  setVGuides((prev) => prev.map((v, idx) => (idx === index ? x : v)))
                }
                return
              }
              if (!draggingCanvas.current) return
              if (tool === 'ruler') {
                setDraftRuler((prev) =>
                  prev
                    ? {
                        start: prev.start,
                        end: e.shiftKey ? snapPoint(prev.start, pt, width, height) : pt,
                      }
                    : null,
                )
              } else if (tool === 'corner') {
                setCorner((c) => ({ ...c, x: pt.x, y: pt.y }))
              }
            }}
            onPointerUp={() => {
              dragGuide.current = null
              if (!draggingCanvas.current) return
              draggingCanvas.current = false
              if (tool === 'ruler' && draftRuler) {
                const dist = Math.hypot(
                  draftRuler.end.x - draftRuler.start.x,
                  draftRuler.end.y - draftRuler.start.y,
                )
                if (dist >= 2) {
                  const entry: RulerEntry = {
                    id: nextId.current++,
                    start: draftRuler.start,
                    end: draftRuler.end,
                  }
                  setRulers((prev) => {
                    const next = [...prev.slice(-19), entry]
                    setSelectedRuler(next.length - 1)
                    return next
                  })
                }
                setDraftRuler(null)
              }
            }}
            onPointerCancel={() => {
              dragGuide.current = null
              draggingCanvas.current = false
              setDraftRuler(null)
            }}
            onPointerLeave={() => {
              if (!draggingCanvas.current) setHoverSample(undefined)
            }}
          >
            <img src={url} alt="原图检查画布" draggable={false} />
            <svg className="inspect-overlay" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <GridLayer preset={grid} width={width} height={height} dpr={dpr} zoom={zoom} />

              {hGuides.map((y, i) => (
                <g key={'hg-' + i}>
                  <line
                    x1={0}
                    y1={y}
                    x2={width}
                    y2={y}
                    stroke="#11111188"
                    strokeWidth="2.6"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1={0}
                    y1={y}
                    x2={width}
                    y2={y}
                    stroke="#44d7b6"
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    className="inspect-guide-hit"
                    x1={0}
                    y1={y}
                    x2={width}
                    y2={y}
                    stroke="transparent"
                    strokeWidth="14"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: tool === 'eyedropper' ? 'none' : 'stroke', cursor: 'ns-resize' }}
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      canvasRef.current?.setPointerCapture(e.pointerId)
                      dragGuide.current = { axis: 'h', index: i }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      setHGuides((prev) => prev.filter((_, idx) => idx !== i))
                    }}
                  />
                </g>
              ))}

              {vGuides.map((x, i) => (
                <g key={'vg-' + i}>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={height}
                    stroke="#11111188"
                    strokeWidth="2.6"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={height}
                    stroke="#44d7b6"
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    className="inspect-guide-hit"
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={height}
                    stroke="transparent"
                    strokeWidth="14"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: tool === 'eyedropper' ? 'none' : 'stroke', cursor: 'ew-resize' }}
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      canvasRef.current?.setPointerCapture(e.pointerId)
                      dragGuide.current = { axis: 'v', index: i }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation()
                      setVGuides((prev) => prev.filter((_, idx) => idx !== i))
                    }}
                  />
                </g>
              ))}

              {rulers.map((r, i) => {
                const seg = measureSegment(r.start, r.end, width, height, dpr)
                const active = i === selectedRuler
                const x = Math.min(seg.x1, seg.x2)
                const y = Math.min(seg.y1, seg.y2)
                return (
                  <g key={r.id}>
                    {seg.width > 0 && seg.height > 0 && (
                      <>
                        <rect
                          x={x}
                          y={y}
                          width={seg.width}
                          height={seg.height}
                          fill={active ? '#ff58281c' : 'transparent'}
                          stroke="#11111188"
                          strokeWidth={active ? '2.6' : '2'}
                          vectorEffect="non-scaling-stroke"
                        />
                        <rect
                          x={x}
                          y={y}
                          width={seg.width}
                          height={seg.height}
                          fill="none"
                          stroke={active ? '#ff6b45' : '#ffffffd8'}
                          strokeWidth={active ? '1.4' : '1'}
                          strokeDasharray={active ? undefined : '4 3'}
                          vectorEffect="non-scaling-stroke"
                        />
                      </>
                    )}
                    <line
                      x1={seg.x1}
                      y1={seg.y1}
                      x2={seg.x2}
                      y2={seg.y2}
                      stroke="#11111199"
                      strokeWidth="2.8"
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1={seg.x1}
                      y1={seg.y1}
                      x2={seg.x2}
                      y2={seg.y2}
                      stroke={active ? '#ff6b45' : '#ffffff'}
                      strokeWidth="1.4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )
              })}

              {draftRuler &&
                (() => {
                  const seg = measureSegment(draftRuler.start, draftRuler.end, width, height, dpr)
                  const x = Math.min(seg.x1, seg.x2)
                  const y = Math.min(seg.y1, seg.y2)
                  return (
                    <g>
                      {seg.width > 0 && seg.height > 0 && (
                        <rect
                          x={x}
                          y={y}
                          width={seg.width}
                          height={seg.height}
                          fill="#ff582824"
                          stroke="#ff6b45"
                          strokeWidth="1.5"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                      <line
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="#111111aa"
                        strokeWidth="3"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="#ff6b45"
                        strokeWidth="1.6"
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  )
                })()}

              {tool === 'corner' && (
                <g>
                  <path
                    d={cornerLines}
                    fill="none"
                    stroke="#111111aa"
                    strokeWidth="2.6"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={cornerLines}
                    fill="none"
                    stroke="#ffffffcc"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                  />
                  {arcPath && (
                    <>
                      <path
                        d={arcPath}
                        fill="none"
                        stroke="#111111bb"
                        strokeWidth="3"
                        vectorEffect="non-scaling-stroke"
                      />
                      <path
                        d={arcPath}
                        fill="none"
                        stroke="#ff6b45"
                        strokeWidth="1.8"
                        vectorEffect="non-scaling-stroke"
                      />
                    </>
                  )}
                </g>
              )}
            </svg>

            <div className="inspect-html-labels" aria-hidden="true">
              {hGuides.map((y, i) => (
                <span
                  key={'hl-' + i}
                  className="inspect-pin-pill guide guide-y"
                  style={{ left: '6px', top: (y / height) * 100 + '%' }}
                >
                  Y {Math.round(y)}
                </span>
              ))}
              {vGuides.map((x, i) => (
                <span
                  key={'vl-' + i}
                  className="inspect-pin-pill guide guide-x"
                  style={{ left: (x / width) * 100 + '%', top: '6px' }}
                >
                  X {Math.round(x)}
                </span>
              ))}
              {activeRulerSpec && (activeRulerSpec.width > 0 || activeRulerSpec.height > 0) && (
                <span
                  className="inspect-pin-pill ruler"
                  style={{
                    left: ((activeRulerSpec.x1 + activeRulerSpec.x2) / 2 / width) * 100 + '%',
                    top: ((activeRulerSpec.y1 + activeRulerSpec.y2) / 2 / height) * 100 + '%',
                  }}
                >
                  {activeRulerSpec.width === 0
                    ? dimLabel(activeRulerSpec.height)
                    : activeRulerSpec.height === 0
                      ? dimLabel(activeRulerSpec.width)
                      : `${fmt(activeRulerSpec.scaledWidth)} × ${fmt(activeRulerSpec.scaledHeight)}`}
                </span>
              )}
              {tool === 'eyedropper' && fgPick && (
                <span
                  className="inspect-color-pin"
                  style={{
                    left: (fgPick.x / width) * 100 + '%',
                    top: (fgPick.y / height) * 100 + '%',
                  }}
                >
                  <i style={{ backgroundColor: fgPick.hex }} />
                  FG
                </span>
              )}
              {tool === 'eyedropper' && bgPick && (
                <span
                  className="inspect-color-pin"
                  style={{
                    left: (bgPick.x / width) * 100 + '%',
                    top: (bgPick.y / height) * 100 + '%',
                  }}
                >
                  <i style={{ backgroundColor: bgPick.hex }} />
                  BG
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="inspect-readout">
          <span>
            原图 {width} × {height} px
            {dpr > 1 ? ` · 逻辑 ${fmt(width / dpr)} × ${fmt(height / dpr)} (${dpr}×)` : ''}
          </span>
          {hoverSample ? (
            <span className="inspect-hover-info">
              <i style={{ backgroundColor: hoverSample.hex }} />
              {hoverSample.hex} · ({hoverSample.x}, {hoverSample.y})
            </span>
          ) : (
            <span className="caption">
              {tool === 'ruler'
                ? '拖动量距 · Shift 锁定方向/1:1'
                : tool === 'eyedropper'
                  ? '点选前景色与背景色测对比度'
                  : '点击原图定位角点，滑块调半径'}
            </span>
          )}
        </div>
      </div>

      {detailPanel}
    </div>
  )
}

export function InspectDialog({
  frameIds,
  initialId,
  frameLabels,
  close,
  notify,
}: {
  frameIds: string[]
  initialId: string
  frameLabels?: string[]
  close: () => void
  notify?: Notice
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const [frameId, setFrameId] = useState(() => (frameIds.includes(initialId) ? initialId : frameIds[0]))

  useEffect(() => {
    const el = dlg.current!
    el.showModal()
    return () => el.close()
  }, [])

  return (
    <dialog
      ref={dlg}
      className="dialog inspect-dialog"
      aria-label="原图检查与标尺"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dlg.current) close()
      }}
    >
      <div className="modal-body inspect-dialog-body">
        <div className="modal-head">
          <div className="inspect-dialog-title">
            <h2>原图检查与标尺</h2>
            {frameIds.length > 1 && (
              <select aria-label="选择检查画面" value={frameId} onChange={(e) => setFrameId(e.target.value)}>
                {frameIds.map((fid, i) => (
                  <option key={fid} value={fid}>
                    {frameLabels?.[i] || `画面 ${i + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button type="button" className="icon" aria-label="关闭窗口" onClick={close}>
            <X />
          </button>
        </div>
        <ImageInspector frameId={frameId} layout="modal" notify={notify} />
      </div>
    </dialog>
  )
}

export function Measurements({
  analysis,
  notify,
  onExpand,
}: {
  analysis: Analysis
  notify?: Notice
  onExpand?: (frameId: string) => void
}) {
  const frameIds = analysis.frameIds?.length ? analysis.frameIds : []
  const measures = analysis.measures || []
  const count = Math.max(frameIds.length, measures.length)
  const [index, setIndex] = useState(0)

  if (!count) {
    return <p className="caption">这份报告没有关联的原图画面。</p>
  }

  const activeId = frameIds[index]
  const activeMeasure = measures[index]

  return (
    <div className="measurements-wrap" key={analysis.created}>
      {count > 1 && (
        <select
          className="measure-frame"
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          aria-label="选择检查画面"
        >
          {Array.from({ length: count }, (_, i) => (
            <option key={i} value={i}>
              图 {i + 1}　{analysis.inputs[i] || ''}
            </option>
          ))}
        </select>
      )}
      <ImageInspector
        frameId={activeId}
        precomputed={activeMeasure}
        layout="inline"
        notify={notify}
        onExpand={onExpand}
      />
    </div>
  )
}
