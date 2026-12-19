import { useRef, useState, useEffect } from 'react'
import { Camera, Check, Film, X } from 'lucide-react'
import { Dialog, Loader, useObject } from './common.tsx'
import { maxShots, readable } from '../shared/model.ts'

export const isClip = (file: File) => file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name)
export type Still = File & { timeMs: number }
export const stampTime = (ms: number) => (ms / 1000).toFixed(2) + ' 秒'
const unsupported = 'Chrome 无法读取这段录屏。请试试 MP4 或 WebM，也可以直接添加截图。'

async function capture(video: HTMLVideoElement, name: string): Promise<Still> {
  const timeMs = Math.round(video.currentTime * 1000)
  const scale = Math.min(1, 2160 / Math.max(video.videoWidth, video.videoHeight))
  if (video.readyState < 2 || video.seeking || !video.videoWidth || video.error)
    throw Error('请等画面加载完成后再试。')
  const c = new OffscreenCanvas(Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale))
  c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height)
  const image = await c.convertToBlob({ type: 'image/webp', quality: 0.95 })
  return Object.assign(new File([image], name + ' ' + stampTime(timeMs) + '.webp', { type: image.type }), {
    timeMs,
  })
}

function seek(v: HTMLVideoElement, time: number) {
  if (v.currentTime === time && v.readyState >= 2 && !v.seeking) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const fail = () => {
      cleanup()
      reject(Error(unsupported))
    }
    const done = () => {
      cleanup()
      resolve()
    }
    const timer = window.setTimeout(fail, 7000)
    function cleanup() {
      window.clearTimeout(timer)
      v.removeEventListener('seeked', done)
      v.removeEventListener('error', fail)
    }
    v.addEventListener('seeked', done)
    v.addEventListener('error', fail)
    v.currentTime = time
  })
}
function Frame({ shot, select, remove }: { shot: Still; select: () => void; remove: () => void }) {
  const src = useObject(shot)
  return (
    <div className="clip-shot">
      <button className="clip-thumb" title="回看这个时间点" onClick={select}>
        {src && <img alt="" src={src} />}
        {stampTime(shot.timeMs)}
      </button>
      <button className="icon" aria-label={'移除 ' + stampTime(shot.timeMs)} onClick={remove}>
        <X />
      </button>
    </div>
  )
}

export function Clip({ file, close, done }: { file: File; close: () => void; done: (shots: Still[]) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const src = useObject(file)
  const [error, setError] = useState(''),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false)
  const [shots, setShots] = useState<Still[]>([])
  const [duration, setDuration] = useState(0)
  const count = Math.min(maxShots, Math.max(2, Math.round(duration * 4)))
  const name = file.name.replace(/\.[^.]+$/, '')
  useEffect(() => {
    const v = video.current
    return () => {
      v?.pause()
    }
  }, [src])
  async function add(auto: boolean) {
    const v = video.current
    if (!v || busy || !ready) return
    v.pause()
    setBusy(true)
    setError('')
    try {
      const next = [...shots]
      if (auto) {
        for (let i = 0; i < count; i++) {
          const t = (i / (count - 1)) * Math.max(0.05, duration - 0.06)
          await seek(v, t)
          next.push(await capture(v, name))
        }
      } else {
        const still = await capture(v, name)
        if (next.some((s) => Math.abs(s.timeMs - still.timeMs) < 25))
          throw Error('这个时间点已经选过了。拖动进度条换一张。')
        next.push(still)
      }
      setShots(next.sort((a, b) => a.timeMs - b.timeMs))
    } catch (e) {
      setError(readable(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog wide title="从录屏中选择画面" close={close} busy={busy}>
      <p className="caption clip-help">
        拖动进度条，在操作前后各截一张。只保存选中的画面和时间点，原视频与声音不会被上传。
      </p>
      <div className="clip-stage">
        {src && (
          <video
            ref={video}
            src={src}
            controls={!busy}
            muted
            playsInline
            disablePictureInPicture
            preload="auto"
            controlsList="nodownload noremoteplayback"
            onLoadedData={() => setReady(true)}
            onDurationChange={(e) => setDuration(e.currentTarget.duration)}
            onError={() => {
              setError(unsupported)
              setReady(false)
            }}
          />
        )}
      </div>
      <div className="clip-tasks">
        <button
          className="btn small"
          disabled={!ready || busy || shots.length >= maxShots}
          onClick={() => add(false)}
        >
          <Camera />
          截取当前画面
        </button>
        {!shots.length && isFinite(duration) && duration > 0.15 && (
          <button className="btn small" disabled={!ready || busy} onClick={() => add(true)}>
            {busy ? <Loader /> : <Film />}均匀取 {count} 张
          </button>
        )}
        <span className="spacer" />
        <span className="caption">{shots.length} / 6</span>
      </div>
      {!!shots.length && (
        <div className="clip-grid">
          {shots.map((s) => (
            <Frame
              key={s.timeMs}
              shot={s}
              select={() => {
                const v = video.current
                if (v) {
                  v.pause()
                  v.currentTime = s.timeMs / 1000
                }
              }}
              remove={() => {
                setError('')
                setShots(shots.filter((x) => x !== s))
              }}
            />
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="error msg">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="btn" onClick={close} disabled={busy}>
          返回
        </button>
        <button className="btn solid" disabled={!shots.length || busy} onClick={() => done(shots)}>
          <Check />
          使用所选画面
        </button>
      </div>
    </Dialog>
  )
}
