import { blank, loadPreferences, activeRoute } from '../shared/preferences.ts'
import {
  applyTheme,
  readCachedTheme,
  saveTheme,
  subscribeTheme,
  type ResolvedTheme,
  type ThemeMode,
} from '../shared/theme.ts'
import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, Check, X } from 'lucide-react'
import { library, saveAnalysis, subscribe } from '../shared/db.ts'
import { readable, type Library, type Params } from '../shared/model.ts'
import { analyze, type Input } from '../shared/analysis.ts'
import { Gallery } from './Gallery.tsx'
import { Detail, type DetailFocus } from './Detail.tsx'
import { Settings } from './Settings.tsx'
import { Crop } from './Crop.tsx'
import { Mix, type Job } from './Analyze.tsx'
import { ImportForm } from './Import.tsx'
import { go, Loader } from './common.tsx'
import './style.css'
import './language.css'
import './measurements.css'

function App() {
  const [route, setRoute] = useState(location.hash.slice(1)),
    [data, setData] = useState<Library>(),
    [err, setErr] = useState('')
  const [message, say] = useState(''),
    [search, setSearch] = useState(''),
    [settings, setSettings] = useState(false),
    [prefs, setPrefs] = useState(blank),
    [theme, setThemeState] = useState<ThemeMode>(readCachedTheme),
    [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => applyTheme(readCachedTheme()))
  const [files, setFiles] = useState<File[]>(),
    [mix, setMix] = useState<Library['items']>(),
    [job, setJob] = useState<Job>()
  const jobActive = useRef(false),
    previous = useRef(''),
    timer = useRef(0)
  const notify = useCallback((text: string) => {
    clearTimeout(timer.current)
    say(text)
    timer.current = window.setTimeout(() => say(''), 4100)
  }, [])
  const showSettings = () => setSettings(true)
  const [path, query] = route.split('?')
  const item = path.startsWith('item/') ? data?.items.find((it) => it.id === path.slice(5)) : undefined
  const crop = path.startsWith('crop/')
  const view = path || 'all'
  const focus = useMemo<DetailFocus | undefined>(() => {
    if (!query) return undefined
    const sp = new URLSearchParams(query)
    const report = sp.has('report') ? Number(sp.get('report')) : undefined
    const spot = sp.has('spot') ? Number(sp.get('spot')) : undefined
    if ((report !== undefined && Number.isFinite(report)) || (spot !== undefined && Number.isFinite(spot))) {
      return {
        ...(report !== undefined && Number.isFinite(report) ? { report } : {}),
        ...(spot !== undefined && Number.isFinite(spot) ? { spot } : {}),
      }
    }
    return undefined
  }, [query])
  const refresh = useCallback(async () => {
    try {
      setData(await library())
    } catch (e) {
      setErr(readable(e))
    }
  }, [])
  useEffect(() => {
    return subscribeTheme((mode, resolved) => {
      setThemeState(mode)
      setResolvedTheme(resolved)
    })
  }, [])
  const changeTheme = (next: ThemeMode) => {
    setThemeState(next)
    setResolvedTheme(applyTheme(next))
    void saveTheme(next)
  }
  const toggleTheme = () => changeTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  useEffect(() => {
    void refresh()
    const stop = subscribe(refresh)
    const hash = () => {
      const full = location.hash.slice(1)
      setRoute(full)
      setMix(undefined)
      setFiles(undefined)
      setSettings(false)
      window.scrollTo(0, 0)
      if (full === 'capture-error') {
        notify('此页无法截图，请在普通网页使用。')
        go('')
      }
    }
    window.addEventListener('hashchange', hash)
    if (view === 'capture-error') hash()
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    const listen = (delta: Record<string, chrome.storage.StorageChange>) => {
      if (delta.modelPreferences) setPrefs((delta.modelPreferences.newValue as typeof prefs) ?? blank())
    }
    chrome.storage.local.onChanged.addListener(listen)
    void loadPreferences()
      .then(setPrefs)
      .catch((e) => notify(readable(e)))
    return () => {
      stop()
      window.removeEventListener('hashchange', hash)
      window.removeEventListener('focus', onFocus)
      chrome.storage.local.onChanged.removeListener(listen)
    }
  }, [])
  useEffect(() => {
    if (!job) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [!!job])
  useEffect(() => {
    if (!path.includes('/')) previous.current = path
    const drop = (e: DragEvent) => {
      e.preventDefault()
      if (!crop && !item && e.dataTransfer?.files.length && !document.querySelector('dialog[open]'))
        setFiles([...e.dataTransfer.files])
    }
    const paste = (e: ClipboardEvent) => {
      if (!crop && !item && e.clipboardData?.files.length && !document.querySelector('dialog[open]'))
        setFiles([...e.clipboardData.files])
    }
    const over = (e: DragEvent) => e.preventDefault()
    document.addEventListener('paste', paste)
    window.addEventListener('drop', drop)
    window.addEventListener('dragover', over)
    return () => {
      document.removeEventListener('paste', paste)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragover', over)
    }
  }, [path, item, crop])
  const start = async (id: string, params: Params, inputs: Input[], combine: boolean) => {
    if (jobActive.current) throw Error('请等待正在进行的分析结束。')
    const routeChoice = activeRoute(prefs, params.mode)
    if (!routeChoice) throw Error('请先在大模型设置里选择可用模型。')
    jobActive.current = true
    const c = new AbortController()
    setJob({
      id,
      started: Date.now(),
      mode: params.mode,
      route: routeChoice,
      stage: '正在准备…',
      cancel: () => c.abort(),
    })
    try {
      const result = await analyze(params, inputs, combine, c.signal, routeChoice, (stage) =>
        setJob((prev) => (prev && prev.id === id ? { ...prev, stage } : prev)),
      )
      if (c.signal.aborted) return false
      await saveAnalysis(id, result)
      await refresh()
      notify('分析已完成，报告已保存到作品')
      return true
    } catch (e) {
      if (!c.signal.aborted) {
        notify(readable(e))
        throw e
      }
      notify('已停止分析')
      return false
    } finally {
      setJob(undefined)
      jobActive.current = false
    }
  }
  const linked = !!Object.keys(prefs.catalogs).length
  const actions = { notify, linked, prefs, settings: showSettings, job, start, refresh }
  const back = () => go(previous.current)
  if (err)
    return (
      <div className="empty">
        <AlertCircle />
        <h3>无法打开灵感库</h3>
        <p>{err}</p>
        <button className="btn" onClick={() => location.reload()}>
          重试
        </button>
      </div>
    )
  if (!data)
    return (
      <div className="empty">
        <Loader />
      </div>
    )
  const busyItem = job && data.items.find((it) => it.id === job.id)
  return (
    <>
      {crop ? (
        <Crop key={path} id={path.slice(5)} notify={notify} />
      ) : item ? (
        <Detail
          key={item.id}
          item={item}
          folders={data.folders}
          back={back}
          focus={focus}
          resolvedTheme={resolvedTheme}
          toggleTheme={toggleTheme}
          {...actions}
        />
      ) : path.startsWith('item/') ? (
        <div className="empty">
          <h3>这件作品已移除</h3>
          <button className="btn" onClick={back}>
            返回灵感库
          </button>
        </div>
      ) : (
        <Gallery
          {...data}
          {...actions}
          view={view}
          search={search}
          setSearch={setSearch}
          addFiles={() => setFiles([])}
          combine={setMix}
          resolvedTheme={resolvedTheme}
          toggleTheme={toggleTheme}
        />
      )}
      {files && (
        <ImportForm
          initial={files}
          folders={data.folders}
          destination={data.folders.find((f) => f.id === view)?.id || ''}
          close={() => setFiles(undefined)}
          notify={notify}
        />
      )}
      {mix && <Mix {...actions} items={mix} close={() => setMix(undefined)} />}
      {settings && (
        <Settings
          notify={notify}
          prefs={prefs}
          update={setPrefs}
          theme={theme}
          resolvedTheme={resolvedTheme}
          setTheme={changeTheme}
          close={() => setSettings(false)}
        />
      )}
      {busyItem && !mix && item?.id !== busyItem.id && (
        <button className="job-indicator" onClick={() => go('item/' + busyItem.id)}>
          <Loader />
          分析中 · {busyItem.title.slice(0, 20)}
          <ArrowRight />
        </button>
      )}
      {message && (
        <div className="toast" role="status">
          {!message.includes('请') && <Check />}
          {message}
          <button aria-label="关闭提示" onClick={() => say('')}>
            <X />
          </button>
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
