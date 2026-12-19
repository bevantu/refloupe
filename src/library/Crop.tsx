import { useEffect, useState, useRef } from 'react'
import { Check, Crop as CropIcon, RotateCcw, X } from 'lucide-react'
import { add } from '../shared/db.ts'
import { prepare, imageData, type Rect } from '../shared/image.ts'
import { readable, newItem, type Stage, type Notice, type Reply } from '../shared/model.ts'
import { Brand, go, useObject, Loader } from './common.tsx'
export function Crop({ id, notify }: { id: string; notify: Notice }) {
  const [data, setData] = useState<Stage>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [rect, setRect] = useState<Rect>()
  const ref = useRef<HTMLImageElement>(null),
    anchor = useRef<{ x: number; y: number } | undefined>(undefined)
  const url = useObject(data?.image)
  useEffect(() => {
    chrome.runtime
      .sendMessage({ action: 'claim', id })
      .then((v: Reply) => {
        if (v.stage)
          setData({ id, details: v.stage.details, image: imageData(v.stage.screenshot), created: Date.now() })
        else setError('这张临时截图已过期，请回到原网页重新框选。')
      })
      .catch((e) => setError(readable(e)))
  }, [id])
  async function cancel() {
    window.close()
    go('')
  }
  async function save() {
    if (!data || !ref.current || busy) return
    setBusy(true)
    const { naturalWidth: w, naturalHeight: h } = ref.current
    try {
      const box = rect
        ? {
            x: Math.round(rect.x * w),
            y: Math.round(rect.y * h),
            w: Math.round(rect.w * w),
            h: Math.round(rect.h * h),
          }
        : undefined
      const s = await prepare(data.image, box)
      const saved = await add(newItem(data.details, [s]), [s])
      location.replace('#item/' + saved.id)
      notify(saved.duplicate ? '这张画面已经收藏过了' : '已收藏，随时可以补充备注')
    } catch (e) {
      notify(readable(e))
      setBusy(false)
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy) return
      if (e.key === 'Escape') rect ? setRect(undefined) : void cancel()
      if (e.key === 'Enter' && e.target === document.body) void save()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  function point(e: React.PointerEvent) {
    const v = ref.current!.getBoundingClientRect(),
      clamp = (v: number) => Math.max(0, Math.min(1, v))
    return { x: clamp((e.clientX - v.left) / v.width), y: clamp((e.clientY - v.top) / v.height) }
  }
  return (
    <main className="crop-page">
      <header className="top">
        <Brand />
        <span className="crumb">框选收藏</span>
        <div className="spacer" />
        <button className="btn" onClick={cancel} disabled={busy}>
          <X />
          取消
        </button>
        <button className="btn" disabled={!rect || busy} onClick={() => setRect(undefined)}>
          <RotateCcw />
          重选
        </button>
        <button className="btn solid" onClick={save} disabled={!url || busy}>
          {busy ? <Loader /> : <Check />}
          {rect ? '收藏选区' : '收藏整张'}
        </button>
      </header>
      <div className="crop-stage">
        {error ? (
          <p>{error}</p>
        ) : url ? (
          <div
            className="crop-img"
            onPointerDown={(e) => {
              if (e.button || busy) return
              e.currentTarget.setPointerCapture(e.pointerId)
              anchor.current = point(e)
              setRect(undefined)
            }}
            onPointerMove={(e) => {
              const a = anchor.current
              if (!a) return
              const b = point(e)
              setRect({
                x: Math.min(a.x, b.x),
                y: Math.min(a.y, b.y),
                w: Math.abs(a.x - b.x),
                h: Math.abs(a.y - b.y),
              })
            }}
            onPointerUp={() => {
              anchor.current = undefined
            }}
            onPointerCancel={() => {
              anchor.current = undefined
              setRect(undefined)
            }}
          >
            <img ref={ref} src={url} draggable={false} alt="当前画面，拖动选取范围" />
            {rect && (
              <div
                className="selection"
                style={{
                  left: rect.x * 100 + '%',
                  top: rect.y * 100 + '%',
                  width: rect.w * 100 + '%',
                  height: rect.h * 100 + '%',
                }}
              />
            )}
          </div>
        ) : (
          <Loader />
        )}
      </div>
      <p className="crop-tip">
        <CropIcon />
        拖动框选需要的部分，按 Enter 保存。请避开私人信息。
      </p>
    </main>
  )
}
