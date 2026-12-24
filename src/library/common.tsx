import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, Copy, LoaderCircle, Moon, Sun, X } from 'lucide-react'
import type { Notice } from '../shared/model.ts'
import { readable } from '../shared/model.ts'
import { shot } from '../shared/db.ts'
import type { ResolvedTheme } from '../shared/theme.ts'
export const accept = 'image/png,image/jpeg,image/webp,image/avif,image/gif'
export function Brand() {
  return (
    <div className="brand">
      <img src="logo.svg" alt="" />
      Refloupe
    </div>
  )
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
  busy = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
      className={wide ? 'dialog wide' : 'dialog'}
    >
      <div className="modal-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭窗口" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Confirm({
  title,
  description,
  confirm,
  label,
  close,
  notify,
}: {
  title: string
  description: string
  label: string
  confirm: () => Promise<void>
  close: () => void
  notify: Notice
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog title={title} close={close} busy={busy}>
      <p className="body-copy">{description}</p>
      <div className="actions">
        <button className="btn" onClick={close} disabled={busy}>
          取消
        </button>
        <button
          className="btn danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await confirm()
              close()
            } catch (e) {
              setBusy(false)
              notify(readable(e))
            }
          }}
        >
          {label}
        </button>
      </div>
    </Dialog>
  )
}
export function CopyButton({
  value,
  children = '复制',
  notify,
  primary = false,
}: {
  value: string
  children?: ReactNode
  notify: Notice
  primary?: boolean
}) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      className={'btn small ' + (primary ? 'solid' : '')}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1800)
        } catch {
          notify('复制失败，请选中文字后手动复制。')
        }
      }}
    >
      {copied ? (
        <>
          <Check />
          已复制
        </>
      ) : (
        <>
          <Copy />
          {children}
        </>
      )}
    </button>
  )
}
export function External({
  href,
  children,
  className = 'text-link',
}: {
  href: string
  children: ReactNode
  className?: string
}) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight />
    </a>
  )
}
export function Loader() {
  return <LoaderCircle className="spin" />
}
export function useObject(blob?: Blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!blob) {
      setUrl('')
      return
    }
    const current = URL.createObjectURL(blob)
    setUrl(current)
    return () => URL.revokeObjectURL(current)
  }, [blob])
  return url
}
export function useShot(id: string) {
  const [value, set] = useState<Awaited<ReturnType<typeof shot>>>()
  useEffect(() => {
    let live = true
    void shot(id)
      .then((v) => {
        if (live) set(v)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  const s = value?.id === id ? value : undefined
  const href = useObject(s?.blob)
  return { s, href }
}
export function Thumb({ id }: { id: string }) {
  const { s } = useShot(id)
  return s ? <img src={s.thumb} alt="" /> : <Loader />
}
export const fmt = (time: number) =>
  new Date(time).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
export const stamp = (time: number) =>
  new Date(time).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
export function Palette({ colors, notify }: { colors: string[]; notify: Notice }) {
  return (
    <div className="palette">
      {colors.map((color) => (
        <button
          key={color}
          title={'复制 ' + color}
          aria-label={'复制色值 ' + color}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(color)
              notify('已复制 ' + color)
            } catch {
              notify(color)
            }
          }}
        >
          <i style={{ backgroundColor: color }} />
          {color}
        </button>
      ))}
    </div>
  )
}
export const go = (view: string) => {
  location.hash = view
}
export function ThemeToggle({ resolved, onToggle }: { resolved: ResolvedTheme; onToggle: () => void }) {
  const label = resolved === 'dark' ? '切换浅色模式' : '切换深色模式'
  return (
    <button type="button" className="icon" aria-label={label} title={label} onClick={onToggle}>
      {resolved === 'dark' ? <Sun /> : <Moon />}
    </button>
  )
}
