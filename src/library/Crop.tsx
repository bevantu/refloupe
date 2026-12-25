import { useEffect, useState, useRef } from 'react'
import { Check, Crop as CropIcon, Plus, Replace, RotateCcw, X } from 'lucide-react'
import { add, attach, replaceShot } from '../shared/db.ts'
import { prepare, imageData, type Rect } from '../shared/image.ts'
import {
  readable,
  newItem,
  maxShots,
  type Stage,
  type Notice,
  type RecentTarget,
  type Reply,
} from '../shared/model.ts'
import { Brand, Dialog, go, useObject, Loader } from './common.tsx'

function SelectionCanvas({
  url,
  rect,
  setRect,
  busy,
  imgRef,
  onDims,
}: {
  url: string
  rect?: Rect
  setRect: (r?: Rect) => void
  busy: boolean
  imgRef: React.RefObject<HTMLImageElement | null>
  onDims?: (w: number, h: number) => void
}) {
  const anchor = useRef<{ x: number; y: number } | undefined>(undefined)
  function point(e: React.PointerEvent) {
    const v = imgRef.current!.getBoundingClientRect(),
      clamp = (v: number) => Math.max(0, Math.min(1, v))
    return { x: clamp((e.clientX - v.left) / v.width), y: clamp((e.clientY - v.top) / v.height) }
  }
  return (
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
      <img
        ref={imgRef}
        src={url}
        draggable={false}
        alt="当前画面，拖动选取范围"
        onLoad={(e) => onDims?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
      />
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
  )
}

function pixelBox(rect: Rect | undefined, w: number, h: number) {
  if (!rect || !w || !h) return undefined
  return {
    x: Math.round(rect.x * w),
    y: Math.round(rect.y * h),
    w: Math.round(rect.w * w),
    h: Math.round(rect.h * h),
  }
}

export function Crop({ id, notify }: { id: string; notify: Notice }) {
  const [data, setData] = useState<Stage>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [rect, setRect] = useState<Rect>(),
    [dims, setDims] = useState<{ w: number; h: number }>(),
    [targets, setTargets] = useState<RecentTarget[]>([]),
    [targetId, setTargetId] = useState('')
  const ref = useRef<HTMLImageElement>(null)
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
    chrome.runtime
      .sendMessage({ action: 'recent' })
      .then((v: Reply) => {
        if (Array.isArray(v.recent)) setTargets(v.recent)
      })
      .catch(() => {})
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
      const box = pixelBox(rect, w, h)
      const s = await prepare(data.image, box)
      if (targetId) {
        await attach(targetId, [s])
        location.replace('#item/' + targetId)
        notify('已追加到所选作品')
        return
      }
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
  const box = pixelBox(rect, dims?.w || 0, dims?.h || 0)
  return (
    <main className="crop-page">
      <header className="top">
        <Brand />
        <span className="crumb">框选收藏</span>
        <div className="spacer" />
        {!!targets.length && (
          <select
            className="crop-target"
            aria-label="保存位置"
            value={targetId}
            disabled={busy}
            onChange={(e) => setTargetId(e.target.value)}
          >
            <option value="">存为新作品</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                追加到「{t.title.slice(0, 16)}」({t.count}/{maxShots})
              </option>
            ))}
          </select>
        )}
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
          <SelectionCanvas
            url={url}
            rect={rect}
            setRect={setRect}
            busy={busy}
            imgRef={ref}
            onDims={(w, h) => setDims({ w, h })}
          />
        ) : (
          <Loader />
        )}
      </div>
      <p className="crop-tip">
        <CropIcon />
        {box
          ? `已选 ${box.w} × ${box.h} px · 按 Enter 保存`
          : '拖动框选需要的部分，按 Enter 保存。请避开私人信息。'}
      </p>
    </main>
  )
}

export function FrameCrop({
  itemId,
  shotId,
  blob,
  shotCount,
  close,
  notify,
  onUpdated,
}: {
  itemId: string
  shotId: string
  blob: Blob
  shotCount: number
  close: () => void
  notify: Notice
  onUpdated: (nextShotId: string) => void
}) {
  const [rect, setRect] = useState<Rect>()
  const [dims, setDims] = useState<{ w: number; h: number }>()
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(0)
  const ref = useRef<HTMLImageElement>(null)
  const url = useObject(blob)
  const currentCount = shotCount + added
  const canAdd = currentCount < maxShots
  const box = pixelBox(rect, dims?.w || 0, dims?.h || 0)
  const valid = !!box && box.w >= 16 && box.h >= 16

  async function commit(mode: 'append' | 'replace') {
    if (!ref.current || !box || busy) return
    setBusy(true)
    try {
      const s = await prepare(blob, box)
      if (mode === 'append') {
        await attach(itemId, [s])
        setAdded((n) => n + 1)
        setRect(undefined)
        onUpdated(s.id)
        notify(`已裁切并追加为第 ${currentCount + 1} 张画面（可继续框选下一块）`)
      } else {
        await replaceShot(itemId, shotId, s)
        onUpdated(s.id)
        notify('已裁切并替换当前画面，取色已更新')
        close()
      }
    } catch (e) {
      notify(readable(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="从当前画面裁切或拆屏" close={close} wide busy={busy}>
      <p className="caption">适合把多屏展板拆成单屏，或裁掉手机壳与浅灰展板，以重新提取精准配色与尺寸比例。</p>
      <div className="frame-crop-stage">
        {url ? (
          <SelectionCanvas
            url={url}
            rect={rect}
            setRect={setRect}
            busy={busy}
            imgRef={ref}
            onDims={(w, h) => setDims({ w, h })}
          />
        ) : (
          <Loader />
        )}
      </div>
      <div className="frame-crop-foot">
        <span className="caption">
          {box ? `选区 ${box.w} × ${box.h} px` : '在画面上拖动框选需要保留的区域'}
        </span>
        <div className="actions">
          <button type="button" className="btn" disabled={!rect || busy} onClick={() => setRect(undefined)}>
            <RotateCcw />
            重选
          </button>
          <button
            type="button"
            className="btn"
            disabled={!valid || !canAdd || busy}
            title={canAdd ? '保留原图，把选区追加为新画面' : `每件作品最多 ${maxShots} 张画面`}
            onClick={() => void commit('append')}
          >
            {busy ? <Loader /> : <Plus />}
            追加为新画面 ({currentCount}/{maxShots})
          </button>
          <button
            type="button"
            className="btn solid"
            disabled={!valid || busy}
            onClick={() => void commit('replace')}
          >
            {busy ? <Loader /> : <Replace />}
            替换当前画面
          </button>
        </div>
      </div>
    </Dialog>
  )
}
