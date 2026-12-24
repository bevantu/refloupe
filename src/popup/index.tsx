import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { ArrowUpRight, Scan, Monitor, Check, LoaderCircle, GalleryVerticalEnd } from 'lucide-react'
import { collectionCount } from '../shared/db.ts'
import { type Intent, type Reply, validUrl, readable } from '../shared/model.ts'
import { subscribeTheme } from '../shared/theme.ts'
import './style.css'
function Popup() {
  const [tab, setTab] = useState<chrome.tabs.Tab>(),
    [count, setCount] = useState(0),
    [error, setError] = useState(''),
    [busy, setBusy] = useState<Intent>(),
    [saved, setSaved] = useState<Reply>()
  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab(t))
    void collectionCount().then(setCount)
    return subscribeTheme(() => {})
  }, [])
  const allowed = !!validUrl(tab?.url) && !tab?.url?.startsWith('https://chromewebstore.google.com/')
  async function act(intent: Intent) {
    if (busy) return
    setBusy(intent)
    setError('')
    try {
      const r: Reply = await chrome.runtime.sendMessage(
        intent === 'library'
          ? { action: 'open', id: saved?.id }
          : { action: 'capture', intent, tabId: tab?.id, windowId: tab?.windowId },
      )
      if (!r?.ok) throw Error(r?.error || '未完成，请稍后重试。')
      if (intent === 'whole') {
        setSaved(r)
        if (!r.duplicate) setCount((x) => x + 1)
      } else window.close()
    } catch (e) {
      setError(readable(e))
    } finally {
      setBusy(undefined)
    }
  }
  return (
    <main>
      <header>
        <img src="logo.svg" alt="" width="29" />
        Refloupe<span>{count} 件收藏</span>
      </header>
      {saved ? (
        <section role="status">
          <Check />
          {saved.duplicate ? '已经收藏过这张画面' : '已保存到灵感库'}
        </section>
      ) : (
        <>
          <button className="primary" disabled={!allowed || !!busy} onClick={() => act('area')}>
            {busy === 'area' ? <LoaderCircle /> : <Scan />}框选收藏<small>选取局部</small>
          </button>
          <button disabled={!allowed || !!busy} onClick={() => act('whole')}>
            {busy === 'whole' ? <LoaderCircle /> : <Monitor />}收藏当前画面<small>可见区域</small>
          </button>
          <p>
            {!allowed
              ? '在普通网页上打开插件，即可截图收藏。'
              : '只保存你选中的内容。点击分析后才会发送给 AI。'}
          </p>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <footer>
        <button disabled={!!busy} onClick={() => act('library')}>
          <GalleryVerticalEnd />
          {saved ? '查看这件作品' : '打开灵感库'}
          <ArrowUpRight className="arrow" />
        </button>
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Popup />)
