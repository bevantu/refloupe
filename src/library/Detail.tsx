import { useState, useEffect, useRef } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Heart,
  Maximize2,
  PenLine,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import { attach, detach, edit, remove } from '../shared/db.ts'
import {
  clean,
  maxShots,
  readable,
  splitTags,
  type Collection,
  type Item,
  type Notice,
} from '../shared/model.ts'
import { accept, Confirm, Dialog, External, Loader, Palette, Thumb, useShot } from './common.tsx'
import { stampTime } from './Clip.tsx'
import { Organizer, filesToShots } from './Import.tsx'
import { AnalysisForm, Working, ReportView, type AnalysisActions } from './Analyze.tsx'
import { download } from '../shared/backup.ts'
function Modify({
  item,
  folders,
  close,
  notify,
}: {
  item: Item
  folders: Collection[]
  close: () => void
  notify: Notice
}) {
  const [title, setTitle] = useState(item.title),
    [author, setAuthor] = useState(item.author),
    [tags, setTags] = useState(item.tags.join('，')),
    [note, setNote] = useState(item.note),
    [folder, setFolder] = useState(item.folder),
    [error, setError] = useState('')
  return (
    <Dialog title="编辑作品" close={close} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            if (!clean(title)) throw Error('请填写作品名称。')
            await edit(item.id, {
              title: clean(title),
              author: clean(author, 80),
              note: clean(note, 2000),
              folder,
              tags: splitTags(tags),
            })
            close()
            notify('已保存作品信息')
          } catch (e) {
            setError(readable(e))
          }
        }}
      >
        <label className="field">
          作品名称
          <input value={title} maxLength={180} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          作者
          <input
            value={author}
            maxLength={80}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="作品的创作者"
          />
        </label>
        <Organizer {...{ folder, folders, tags, setFolder, setTags }} />
        <label className="field">
          个人备注
          <textarea
            value={note}
            rows={4}
            onChange={(e) => setNote(e.target.value)}
            placeholder="喜欢它的哪里，打算怎样用？"
            maxLength={2000}
          />
        </label>
        <p className="caption">备注只保存在本机，不随图片发给 AI。</p>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button className="btn solid">保存修改</button>
        </div>
      </form>
    </Dialog>
  )
}
function Zoom({ url, close }: { url: string; close: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null)
  const [full, toggle] = useState(false)
  useEffect(() => {
    const el = dlg.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dlg}
      className={'zoom ' + (full ? 'native' : '')}
      aria-label="放大查看"
      onCancel={close}
      onClick={close}
    >
      <button className="icon" aria-label="关闭大图" onClick={close}>
        <X />
      </button>
      <img
        src={url}
        alt="原尺寸画面"
        onClick={(e) => {
          e.stopPropagation()
          toggle(!full)
        }}
      />
    </dialog>
  )
}
export function Detail({
  item,
  folders,
  back,
  ...actions
}: { item: Item; folders: Collection[]; back: () => void } & AnalysisActions) {
  const { notify, job, settings } = actions
  const [frame, setFrame] = useState(item.cover.id),
    [dialog, setDialog] = useState<'' | 'delete' | 'detach' | 'edit' | 'zoom'>(''),
    [busy, setBusy] = useState(false)
  const [config, setConfig] = useState<string | null>(null),
    [ri, select] = useState(0),
    [marked, setMarked] = useState(-1)
  const viewer = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLDivElement>(null)
  const pos = Math.max(0, item.shots.indexOf(frame)),
    id = item.shots[pos],
    { s, href } = useShot(id)
  const report = item.reports[ri] || item.reports[0],
    folder = folders.find((f) => f.id === item.folder)
  const working = job?.id === item.id
  const close = () => setDialog('')
  const technique = report?.result.techniques[marked]
  const spot = technique?.spot
  const visible = spot && report.frameIds?.[spot.image - 1] === id
  function mark(index: number) {
    const target = report.result.techniques[index]?.spot
    const frameId = target && report.frameIds?.[target.image - 1]
    if (frameId && item.shots.includes(frameId)) {
      setFrame(frameId)
      setMarked(index)
      viewer.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    } else setMarked(-1)
  }
  function move(id: string) {
    setMarked(-1)
    setFrame(id)
  }
  function showForm(value: string | null) {
    setMarked(-1)
    setConfig(value)
    panel.current?.scrollTo(0, 0)
  }
  async function append(files: File[]) {
    if (!files.length) return
    if (files.length + item.shots.length > maxShots) {
      notify('一件作品最多有 6 张画面。')
      return
    }
    setBusy(true)
    try {
      const shots = await filesToShots(files)
      await attach(item.id, shots)
      move(shots.at(-1)!.id)
      notify('已追加画面，可重新分析')
    } catch (e) {
      notify(readable(e))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    const onKeys = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || (e.target as HTMLElement).matches('input,textarea,select'))
        return
      if (e.key === 'Escape') visible ? setMarked(-1) : back()
      if (e.key === 'ArrowLeft' && pos > 0) move(item.shots[pos - 1])
      if (e.key === 'ArrowRight' && pos < item.shots.length - 1) move(item.shots[pos + 1])
    }
    function paste(e: ClipboardEvent) {
      if (e.clipboardData?.files.length && !busy && !document.querySelector('dialog[open]') && !working) {
        e.preventDefault()
        void append(Array.from(e.clipboardData.files))
      }
    }
    window.addEventListener('keydown', onKeys)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', onKeys)
      window.removeEventListener('paste', paste)
    }
  })
  return (
    <div className="detail">
      <header className="top">
        <button className="plain back" onClick={back}>
          <ArrowLeft />
          灵感库
        </button>
        <span className="slash">/</span>
        <b>{item.title}</b>
        <div className="spacer" />
        <button
          className="icon"
          onClick={() => edit(item.id, { favorite: !item.favorite }).catch((e) => notify(readable(e)))}
          aria-label={item.favorite ? '取消最爱' : '加入最爱'}
          title="最爱"
        >
          <Heart className={item.favorite ? 'heart' : ''} fill={item.favorite ? 'currentColor' : 'none'} />
        </button>
        <button className="icon" onClick={() => setDialog('edit')} aria-label="编辑作品" title="编辑作品">
          <PenLine />
        </button>
        <button
          className="icon"
          disabled={working}
          onClick={() => setDialog('delete')}
          aria-label="删除作品"
          title="删除作品"
        >
          <Trash2 />
        </button>
        <button className="icon" onClick={settings} aria-label="设置" title="设置">
          <Settings2 />
        </button>
      </header>
      <main className="detail-main">
        <div className="media-panel">
          <div className="viewer" ref={viewer}>
            {s && href ? (
              <button className="view-art" onClick={() => setDialog('zoom')} aria-label="放大查看">
                <span
                  className="art-space"
                  style={{
                    width: 'min(100cqw,' + (s.width / s.height) * 100 + 'cqh)',
                    height: 'min(100cqh,' + (s.height / s.width) * 100 + 'cqw)',
                  }}
                >
                  <img alt={item.title} src={href} />
                  {visible && (
                    <span
                      className="art-pin"
                      aria-hidden="true"
                      style={{ left: spot.x + '%', top: spot.y + '%' }}
                    />
                  )}
                </span>
              </button>
            ) : (
              <Loader />
            )}
            {visible && (
              <button
                className={'pin-label' + (spot.y > 60 ? ' pin-high' : '')}
                aria-label="收起标记"
                onClick={() => setMarked(-1)}
              >
                <span>大致位置 · {technique.term}</span>
                <X />
              </button>
            )}
            <div className="view-tools">
              {s && (
                <button
                  aria-label="下载图片"
                  title="下载图片"
                  className="icon"
                  onClick={() => download(s.blob, 'Design-Lens-' + (pos + 1) + '.' + s.blob.type.split('/')[1])}
                >
                  <ArrowDownToLine />
                </button>
              )}
              <button
                aria-label="查看大图"
                title="查看大图"
                className="icon"
                disabled={!s}
                onClick={() => setDialog('zoom')}
              >
                <Maximize2 />
              </button>
            </div>
            {pos > 0 && (
              <button aria-label="上一张" onClick={() => move(item.shots[pos - 1])} className="icon prev">
                <ChevronLeft />
              </button>
            )}
            {pos < item.shots.length - 1 && (
              <button aria-label="下一张" onClick={() => move(item.shots[pos + 1])} className="icon next">
                <ChevronRight />
              </button>
            )}
          </div>
          <div className="strip">
            <div className="thumbs">
              {item.shots.map((k, i) => (
                <button
                  aria-label={'画面 ' + (i + 1)}
                  className={'thumb ' + (id === k ? 'active' : '')}
                  key={k}
                  onClick={() => move(k)}
                >
                  <Thumb id={k} />
                </button>
              ))}
              {item.shots.length < maxShots && (
                <button
                  className="thumb-add"
                  disabled={busy || working}
                  aria-label="追加画面"
                  title="从文件追加画面，也可直接粘贴图片"
                  onClick={() => file.current?.click()}
                >
                  {busy ? <Loader /> : <Plus />}
                </button>
              )}
            </div>
            <input
              type="file"
              accept={accept}
              ref={file}
              multiple
              hidden
              onChange={(e) => {
                void append([...(e.target.files || [])])
                e.target.value = ''
              }}
            />
            {pos > 0 && (
              <button className="plain small" disabled={working} onClick={() => setDialog('detach')}>
                移除这张
              </button>
            )}
            <div className="spacer" />
            {s && (
              <span className="size">
                {s.timeMs !== undefined && '录屏 ' + stampTime(s.timeMs) + ' · '}
                {s.width} × {s.height}
              </span>
            )}
          </div>
          <div className="palette-head">
            <h3>画面配色</h3>
            <span>从图片取样，点击复制</span>
          </div>
          {s && <Palette colors={s.palette} notify={notify} />}
          <div className="meta">
            <div className="panel-title">
              <h2>{item.title}</h2>
              {item.url && <External href={item.url}>原作品</External>}
            </div>
            <div className="byline">
              {item.author && <span>{item.author} · </span>}
              {item.source}　{new Date(item.created).toLocaleDateString('zh-CN')}
              {folder && '　/　' + folder.name}
            </div>
            {!!item.tags.length && (
              <div className="chips">
                {item.tags.map((t) => (
                  <span key={t} className="chip">
                    {t}
                  </span>
                ))}
              </div>
            )}
            {item.note && <p className="note">{item.note}</p>}
            <button className="plain" onClick={() => setDialog('edit')}>
              <PenLine />
              {item.note ? '编辑备注与分类' : '添加备注与分类'}
            </button>
          </div>
        </div>
        <div className="analysis-panel" ref={panel}>
          {working && <Working job={job} />}
          {config !== null || !report ? (
            <div hidden={working}>
              <AnalysisForm
                {...actions}
                item={item}
                initial={report}
                project={config ?? ''}
                back={
                  report
                    ? () => {
                        select(0)
                        showForm(null)
                      }
                    : undefined
                }
              />
            </div>
          ) : (
            !working && (
              <ReportView
                key={report.created}
                item={item}
                analysis={report}
                notify={notify}
                reanalyze={(draft = '') => showForm(draft)}
                marked={visible ? marked : -1}
                mark={mark}
                select={(i) => {
                  setMarked(-1)
                  select(i)
                }}
              />
            )
          )}
        </div>
      </main>
      {dialog === 'edit' && <Modify {...{ item, folders, close, notify }} />}
      {dialog === 'zoom' && href && <Zoom url={href} close={close} />}
      {dialog === 'delete' && (
        <Confirm
          title="删除这件作品？"
          description="这件作品的图片、笔记与分析将从本机移除。此操作无法撤销。"
          label="删除作品"
          {...{ notify, close }}
          confirm={async () => {
            await remove(item.id)
            back()
            notify('已删除作品')
          }}
        />
      )}
      {dialog === 'detach' && (
        <Confirm
          title="移除这张画面？"
          description="已生成的分析会保留，之后的分析不会再包含这张图片。"
          label="移除"
          {...{ notify, close }}
          confirm={async () => {
            await detach(item.id, id)
            move(item.cover.id)
          }}
        />
      )}
    </div>
  )
}
