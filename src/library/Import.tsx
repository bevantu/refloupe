import { useEffect, useRef, useState } from 'react'
import { FolderPlus, ImagePlus, Plus, X } from 'lucide-react'
import { accept, Dialog, Loader, go, useObject } from './common.tsx'
import { add, saveFolder } from '../shared/db.ts'
import {
  maxShots,
  newItem,
  readable,
  splitTags,
  clean,
  sourceFor,
  validUrl,
  type Notice,
  type Collection,
  type Shot,
} from '../shared/model.ts'
import { prepare } from '../shared/image.ts'
import { Clip, isClip, type Still } from './Clip.tsx'
function Preview({ file, remove }: { file: File; remove: () => void }) {
  const url = useObject(file)
  return (
    <div className="file-preview">
      <img src={url} alt={file.name} />
      <button className="icon" type="button" aria-label={'移除 ' + file.name} onClick={remove}>
        <X />
      </button>
    </div>
  )
}
export function FolderForm({
  current,
  close,
  done,
}: {
  current?: Collection
  close: () => void
  done: (folder: Collection) => void
}) {
  const [name, setName] = useState(current?.name || ''),
    [error, setError] = useState('')
  return (
    <Dialog title={current ? '重命名文件夹' : '新建文件夹'} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            done(await saveFolder(name, current))
          } catch (e) {
            setError(readable(e))
          }
        }}
      >
        <label className="field">
          文件夹名称
          <input
            autoFocus
            value={name}
            placeholder="比如，音乐产品"
            maxLength={36}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button className="btn solid" disabled={!name.trim()}>
            <FolderPlus />
            {current ? '保存' : '创建'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
export function Organizer({
  folder,
  folders,
  tags,
  setFolder,
  setTags,
}: {
  folder: string
  folders: Collection[]
  tags: string
  setFolder: (s: string) => void
  setTags: (s: string) => void
}) {
  return (
    <div className="field-pair">
      <label className="field">
        文件夹
        <select value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="">未分类</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        标签
        <input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          maxLength={520}
          placeholder="用逗号分隔"
        />
      </label>
    </div>
  )
}
export async function filesToShots(files: File[]) {
  const shots: Shot[] = []
  for (const file of files) {
    const shot = await prepare(file)
    const at = (file as Partial<Still>).timeMs
    if (typeof at === 'number' && Number.isFinite(at)) shot.timeMs = at
    shots.push(shot)
  }
  return shots
}
export function ImportForm({
  initial = [],
  close,
  folders,
  destination,
  notify,
}: {
  initial?: File[]
  close: () => void
  folders: Collection[]
  destination: string
  notify: Notice
}) {
  const [clip, setClip] = useState<File | undefined>(
    initial.length === 1 && isClip(initial[0]) ? initial[0] : undefined,
  )
  const [files, setFiles] = useState<File[]>(initial.filter((f) => !isClip(f)).slice(0, maxShots)),
    [title, setTitle] = useState(''),
    [author, setAuthor] = useState(''),
    [url, setUrl] = useState(''),
    [tags, setTags] = useState('')
  const [folder, setFolder] = useState(destination),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(
      initial.length > 1 && initial.some(isClip)
        ? '请一次只添加一段录屏，已保留选中的图片。'
        : initial.length > maxShots
          ? '每次最多选 6 张，已选中前 6 张。'
          : '',
    )
  const input = useRef<HTMLInputElement>(null)
  function append(more: File[]) {
    if (!more.length || busy || clip) return
    if (more.some(isClip)) {
      if (more.length !== 1 || files.length) {
        setError('录屏需要单独添加，每次一段。')
        return
      }
      setError('')
      setClip(more[0])
      return
    }
    if (files.length + more.length > maxShots) {
      setError('一件作品最多有 6 张图。')
      return
    }
    setError('')
    setFiles([...files, ...more])
  }
  useEffect(() => {
    function receive(e: ClipboardEvent) {
      if (e.clipboardData?.files.length && !busy) {
        e.preventDefault()
        append(Array.from(e.clipboardData.files))
      }
    }
    window.addEventListener('paste', receive)
    return () => window.removeEventListener('paste', receive)
  })
  const defaultTitle = files[0]?.name.replace(/\.[^.]+$/, '') || '未命名作品'
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!files.length || busy) return
    setBusy(true)
    try {
      const link = validUrl(url)
      if (url.trim() && !link) throw Error('请输入完整的网址，例如 https://example.com')
      const shots = await filesToShots(files)
      const item = newItem(
        {
          title: clean(title) || clean(defaultTitle),
          author: clean(author, 80),
          url: link,
          source: sourceFor(link),
        },
        shots,
        folder,
      )
      item.tags = splitTags(tags)
      const saved = await add(item, shots, false)
      close()
      go('item/' + saved.id)
      notify('已收藏 ' + shots.length + ' 张画面')
    } catch (e) {
      setError(readable(e))
      setBusy(false)
    }
  }
  if (clip)
    return (
      <Clip
        file={clip}
        close={() => setClip(undefined)}
        done={(frames) => {
          setFiles(frames)
          if (!title.trim()) setTitle(clean(clip.name.replace(/\.[^.]+$/, '')))
          setClip(undefined)
          setError('')
        }}
      />
    )
  return (
    <Dialog title="添加作品" close={close} wide busy={busy}>
      <form
        onSubmit={submit}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          append(Array.from(e.dataTransfer.files))
        }}
      >
        <input
          type="file"
          multiple
          accept={files.length ? accept : accept + ',video/mp4,video/webm,video/quicktime,.mov'}
          hidden
          ref={input}
          onChange={(e) => {
            append(Array.from(e.target.files || []))
            e.target.value = ''
          }}
        />
        {!files.length ? (
          <button className="dropzone" type="button" onClick={() => input.current?.click()}>
            <ImagePlus />
            <strong>选择图片或录屏，或拖到这里</strong>
            <span>可粘贴图片，最多 6 张，每张不超过 20 MB · 录屏每次一段</span>
          </button>
        ) : (
          <>
            <div className="file-row">
              {files.map((file, i) => (
                <Preview
                  key={i + file.name}
                  file={file}
                  remove={() => setFiles(files.filter((_, k) => k !== i))}
                />
              ))}
              {files.length < maxShots && (
                <button
                  className="thumb-add"
                  type="button"
                  title="添加画面"
                  onClick={() => input.current?.click()}
                >
                  <Plus />
                </button>
              )}
            </div>
            <p className="caption">首张作为封面，其余作为这件作品的其他画面。</p>
          </>
        )}
        <label className="field">
          作品名称
          <input
            value={title}
            placeholder={files.length ? defaultTitle : '默认使用图片文件名'}
            maxLength={180}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="field-pair">
          <label className="field">
            作者
            <input
              value={author}
              placeholder="可选"
              maxLength={80}
              onChange={(e) => setAuthor(e.target.value)}
            />
          </label>
          <label className="field">
            作品链接
            <input
              value={url}
              placeholder="https://"
              maxLength={4096}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
        </div>
        <Organizer {...{ folder, folders, tags, setFolder, setTags }} />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="btn" type="button" onClick={close} disabled={busy}>
            取消
          </button>
          <button className="btn solid" disabled={!files.length || busy}>
            {busy ? <Loader /> : <Plus />}保存作品
          </button>
        </div>
      </form>
    </Dialog>
  )
}
