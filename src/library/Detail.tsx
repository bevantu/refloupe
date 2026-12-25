import { useState, useEffect, useRef } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Crop as CropIcon,
  Heart,
  MapPin,
  Maximize2,
  PenLine,
  Plus,
  Ruler,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import { attach, detach, edit, remove, setCover } from '../shared/db.ts'
import {
  clean,
  maxShots,
  readable,
  splitTags,
  type Collection,
  type Item,
  type Notice,
  type Spot,
} from '../shared/model.ts'
import { accept, Confirm, Dialog, External, Loader, Palette, ThemeToggle, Thumb, useShot } from './common.tsx'
import { stampTime } from './Clip.tsx'
import { FrameCrop } from './Crop.tsx'
import { Organizer, filesToShots } from './Import.tsx'
import { AnalysisForm, Working, ReportView, type AnalysisActions } from './Analyze.tsx'
import { InspectDialog } from './Measurements.tsx'
import { download } from '../shared/backup.ts'
import type { ResolvedTheme } from '../shared/theme.ts'

export type DetailFocus = { report?: number; spot?: number }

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
function boxCoords(s: Spot) {
  const left = Math.max(0, Math.min(96, s.x - (s.w || 0) / 2))
  const top = Math.max(0, Math.min(96, s.y - (s.h || 0) / 2))
  const width = Math.max(4, Math.min(100 - left, s.w || 0))
  const height = Math.max(4, Math.min(100 - top, s.h || 0))
  return { left, top, width, height }
}
export function Detail({
  item,
  folders,
  back,
  focus,
  resolvedTheme,
  toggleTheme,
  ...actions
}: {
  item: Item
  folders: Collection[]
  back: () => void
  focus?: DetailFocus
  resolvedTheme: ResolvedTheme
  toggleTheme: () => void
} & AnalysisActions) {
  const { notify, job, settings, prefs, refresh } = actions
  const [frame, setFrame] = useState(item.cover.id),
    [dialog, setDialog] = useState<'' | 'delete' | 'detach' | 'edit' | 'zoom' | 'crop' | 'inspect'>(''),
    [inspectId, setInspectId] = useState(''),
    [busy, setBusy] = useState(false)
  const [config, setConfig] = useState<string | null>(null),
    [ri, select] = useState(0),
    [marked, setMarked] = useState(-1),
    [showAll, setShowAll] = useState(false)
  const viewer = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLDivElement>(null)
  const report = item.reports[ri] || item.reports[0],
    folder = folders.find((f) => f.id === item.folder)
  const mixFrames = report?.frameIds?.filter((fid) => !item.shots.includes(fid)) || []
  const isMixReport = !!report?.combine && mixFrames.length > 0
  const displayIds = [...new Set([...item.shots, ...(report?.frameIds || [])])]
  const id = displayIds.includes(frame) ? frame : item.shots[0]
  const pos = item.shots.indexOf(id)
  const { s, href } = useShot(id)
  const working = job?.id === item.id
  const close = () => setDialog('')
  const openInspect = (targetId: string) => {
    setInspectId(targetId)
    setDialog('inspect')
  }
  const technique = report?.result.techniques[marked]
  const spot = technique?.spot
  const primaryVisible = !!spot && report.frameIds?.[spot.image - 1] === id
  const extraVisible = (technique?.extraSpots || []).filter((es) => report.frameIds?.[es.image - 1] === id)
  const otherSpots = [spot, ...(technique?.extraSpots || [])].filter(
    (sp): sp is Spot =>
      !!sp && sp.image > 0 && !!report.frameIds?.[sp.image - 1] && report.frameIds[sp.image - 1] !== id,
  )
  const visible = primaryVisible || extraVisible.length > 0
  const hasBox = !!(spot?.w && spot?.h)
  const primaryBox = spot && hasBox ? boxCoords(spot) : null
  const overviewSpots =
    showAll && report
      ? report.result.techniques
          .map((t, index) => ({ t, index, spot: t.spot }))
          .filter((x) => !!x.spot && x.spot.image > 0 && report.frameIds?.[x.spot.image - 1] === id)
      : []

  useEffect(() => {
    if (!focus) return
    let targetReportIdx = ri
    if (focus.report !== undefined) {
      const idx = item.reports.findIndex((r) => r.created === focus.report)
      if (idx >= 0) {
        targetReportIdx = idx
        select(idx)
        setConfig(null)
      }
    }
    const targetReport = item.reports[targetReportIdx] || item.reports[0]
    if (focus.spot !== undefined && targetReport) {
      const t = targetReport.result.techniques[focus.spot]
      const fid = t?.spot && targetReport.frameIds?.[t.spot.image - 1]
      if (fid) {
        setFrame(fid)
        setMarked(focus.spot)
        setShowAll(false)
      }
    }
  }, [focus, item.id])

  function mark(index: number) {
    if (index < 0) {
      setMarked(-1)
      return
    }
    const target = report?.result.techniques[index]?.spot
    const frameId = target && report.frameIds?.[target.image - 1]
    if (frameId && (item.shots.includes(frameId) || report.frameIds?.includes(frameId))) {
      setFrame(frameId)
      setMarked(index)
      setShowAll(false)
      viewer.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    } else setMarked(-1)
  }
  function move(nextId: string) {
    setMarked(-1)
    setFrame(nextId)
  }
  function showForm(value: string | null) {
    setMarked(-1)
    setShowAll(false)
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
      if (e.key === 'ArrowRight' && pos >= 0 && pos < item.shots.length - 1) move(item.shots[pos + 1])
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
  const hasAnySpots =
    !!report &&
    report.result.techniques.some(
      (t) => t.spot && t.spot.image > 0 && report.frameIds?.[t.spot.image - 1] === id,
    )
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
        <ThemeToggle resolved={resolvedTheme} onToggle={toggleTheme} />
        <button className="icon" onClick={settings} aria-label="设置" title="设置">
          <Settings2 />
        </button>
      </header>
      <main className="detail-main">
        <div className="media-panel">
          <div className="viewer" ref={viewer}>
            {s && href ? (
              <>
                <button className="view-art" onClick={() => setDialog('zoom')} aria-label="放大查看">
                  <span
                    className="art-space"
                    style={{
                      width: 'min(100cqw,' + (s.width / s.height) * 100 + 'cqh)',
                      height: 'min(100cqh,' + (s.height / s.width) * 100 + 'cqw)',
                    }}
                  >
                    <img alt={item.title} src={href} />
                    {primaryVisible &&
                      (primaryBox ? (
                        <span
                          className="art-pin art-box"
                          aria-hidden="true"
                          style={{
                            left: primaryBox.left + '%',
                            top: primaryBox.top + '%',
                            width: primaryBox.width + '%',
                            height: primaryBox.height + '%',
                          }}
                        />
                      ) : (
                        <span
                          className="art-pin"
                          aria-hidden="true"
                          style={{ left: spot!.x + '%', top: spot!.y + '%' }}
                        />
                      ))}
                    {extraVisible.map((es, idx) => {
                      const b = es.w && es.h ? boxCoords(es) : null
                      return b ? (
                        <span
                          key={idx}
                          className="art-pin-extra"
                          aria-hidden="true"
                          style={{
                            left: b.left + '%',
                            top: b.top + '%',
                            width: b.width + '%',
                            height: b.height + '%',
                          }}
                        />
                      ) : null
                    })}
                  </span>
                </button>
                {!!overviewSpots.length && (
                  <div
                    className="art-overlay"
                    style={{
                      width: 'min(100cqw,' + (s.width / s.height) * 100 + 'cqh)',
                      height: 'min(100cqh,' + (s.height / s.width) * 100 + 'cqw)',
                    }}
                  >
                    {overviewSpots.map(({ t, index, spot: sp }) => (
                      <button
                        key={index}
                        type="button"
                        className={'art-overview-pin' + (marked === index ? ' active' : '')}
                        title={t.term}
                        aria-label={'查看手法 ' + t.term}
                        style={{ left: sp!.x + '%', top: sp!.y + '%' }}
                        onClick={() => {
                          setMarked(index)
                          setShowAll(false)
                        }}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <Loader />
            )}
            <div className="view-tools">
              {s && (
                <>
                  {hasAnySpots && (
                    <button
                      aria-label="总览标注位置"
                      aria-pressed={showAll}
                      title="在图上标出全部手法位置"
                      className={'icon' + (showAll ? ' active-tool' : '')}
                      onClick={() => {
                        setMarked(-1)
                        setShowAll(!showAll)
                      }}
                    >
                      <MapPin />
                    </button>
                  )}
                  {pos >= 0 && (
                    <button
                      aria-label="裁切局部"
                      title="从当前图裁切或拆屏"
                      className="icon"
                      disabled={working}
                      onClick={() => setDialog('crop')}
                    >
                      <CropIcon />
                    </button>
                  )}
                  <button
                    aria-label="原图检查与标尺"
                    title="原图检查与标尺（量距、吸管对比度、参考线与网格）"
                    className="icon"
                    onClick={() => openInspect(id)}
                  >
                    <Ruler />
                  </button>
                  <button
                    aria-label="下载图片"
                    title="下载图片"
                    className="icon"
                    onClick={() =>
                      download(
                        s.blob,
                        'Refloupe-' + (pos >= 0 ? pos + 1 : 'mix') + '.' + s.blob.type.split('/')[1],
                      )
                    }
                  >
                    <ArrowDownToLine />
                  </button>
                </>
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
            {pos >= 0 && pos < item.shots.length - 1 && (
              <button aria-label="下一张" onClick={() => move(item.shots[pos + 1])} className="icon next">
                <ChevronRight />
              </button>
            )}
          </div>
          {visible && technique && (
            <div className="pin-label-bar">
              <button className="pin-label" aria-label="收起标记" onClick={() => setMarked(-1)}>
                <span>
                  {hasBox ? '图示区域' : '大致位置'} · {technique.term}
                </span>
                <X />
              </button>
              {otherSpots.map((sp, i) => (
                <button
                  key={i}
                  type="button"
                  className="pin-jump"
                  onClick={() => setFrame(report.frameIds![sp.image - 1])}
                >
                  对照图 {sp.image}
                </button>
              ))}
            </div>
          )}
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
              <>
                <button
                  className="plain small"
                  disabled={working}
                  onClick={() =>
                    setCover(item.id, id)
                      .then(() => notify('已设为封面'))
                      .catch((e) => notify(readable(e)))
                  }
                >
                  设为封面
                </button>
                <button className="plain small" disabled={working} onClick={() => setDialog('detach')}>
                  移除这张
                </button>
              </>
            )}
            <div className="spacer" />
            {s && (
              <span className="size">
                {s.timeMs !== undefined && '录屏 ' + stampTime(s.timeMs) + ' · '}
                {s.width} × {s.height}
              </span>
            )}
          </div>
          {isMixReport && (
            <div className="mix-refs">
              <span className="caption">融合参考画面（共 {report.frameIds!.length} 张）</span>
              <div className="thumbs">
                {report.frameIds!.map((fid, i) => (
                  <button
                    key={fid + '-' + i}
                    type="button"
                    aria-label={'融合画面 ' + (i + 1)}
                    className={'thumb ' + (id === fid ? 'active' : '')}
                    onClick={() => move(fid)}
                  >
                    <Thumb id={fid} />
                    <em className="mix-tag">图{i + 1}</em>
                  </button>
                ))}
              </div>
            </div>
          )}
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
                activeFrameId={id}
                prefs={prefs}
                settings={settings}
                refresh={refresh}
                notify={notify}
                reanalyze={(draft = '') => showForm(draft)}
                marked={visible ? marked : -1}
                mark={mark}
                onInspect={(fid) => openInspect(fid || id)}
                select={(i) => {
                  setMarked(-1)
                  setShowAll(false)
                  select(i)
                }}
              />
            )
          )}
        </div>
      </main>
      {dialog === 'edit' && <Modify {...{ item, folders, close, notify }} />}
      {dialog === 'zoom' && href && <Zoom url={href} close={close} />}
      {dialog === 'inspect' && (
        <InspectDialog
          frameIds={displayIds}
          initialId={inspectId || id}
          frameLabels={displayIds.map((fid, i) => {
            const shotIdx = item.shots.indexOf(fid)
            return shotIdx >= 0 ? `画面 ${shotIdx + 1}` : `关联画面 ${i + 1}`
          })}
          close={close}
          notify={notify}
        />
      )}
      {dialog === 'crop' && s && pos >= 0 && (
        <FrameCrop
          itemId={item.id}
          shotId={id}
          blob={s.blob}
          shotCount={item.shots.length}
          close={close}
          notify={notify}
          onUpdated={(nextId) => {
            setMarked(-1)
            setFrame(nextId)
          }}
        />
      )}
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
