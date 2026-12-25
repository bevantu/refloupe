import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  AlignJustify,
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Columns3,
  GraduationCap,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Copy,
  Ellipsis,
  Folder,
  Heart,
  Image as ImageIcon,
  Images,
  Layers3,
  LayoutGrid,
  Menu,
  PanelLeft,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { add, edit, deleteFolder } from '../shared/db.ts'
import {
  newItem,
  readable,
  type Library,
  type Item,
  type Site,
  type Notice,
  sourceNames,
} from '../shared/model.ts'
import { layerHints, layers } from '../../bridge/contract.mjs'
import { prepare } from '../shared/image.ts'
import { glossary, masteredKey, type Example } from '../shared/words.ts'
import { home } from '../shared/sites.ts'
import { isMac } from '../shared/platform.ts'
import { Brand, Confirm, Dialog, External, go, Loader, fmt, ThemeToggle, useShot } from './common.tsx'
import { FolderForm } from './Import.tsx'
import type { ResolvedTheme } from '../shared/theme.ts'
const views = [
  { id: 'all', name: '全部收藏', icon: LayoutGrid },
  { id: 'fav', name: '我的最爱', icon: Heart },
  { id: 'review', name: '已分析', icon: Sparkles },
  { id: 'queue', name: '待分析', icon: Clock3 },
]
const samples = [
  {
    id: 'orbit',
    title: 'Orbit · 黑胶唱片',
    topic: '海报排版',
    desc: '含设计讲解示例',
    tip: '右侧的黑胶被画面边缘裁切，中央盘标仍然完整。试着想象把整张唱片缩进画面里，比较哪一种构图更有张力。',
  },
  {
    id: 'studio',
    title: 'Forma · 资产总览',
    topic: '数据展示',
    desc: '界面层级',
    tip: '主余额被放在左侧的大面积浅色区，支出占比则用深色背景分隔。观察两组数字在大小、明度和留白上的区别。',
  },
  {
    id: 'ridge',
    title: 'Altitude · 山间徒步',
    topic: '旅行网站',
    desc: '氛围与留白',
    tip: '山林从远到近逐层变暗，白色大标题和浅色圆日在两侧取得平衡。留意底部的文字为什么放在最暗的地方。',
  },
]
function Mark({ name }: { name: string }) {
  const idx = sourceNames.indexOf(name as Site)
  return idx < 0 ? (
    <ImageIcon size={16} />
  ) : (
    <span className={'mark site' + idx} aria-hidden="true">
      {['D', 'Bē', 'L', 'W.', 'M'][idx]}
    </span>
  )
}
function Starters({ notify }: { notify: Notice }) {
  const [busy, setBusy] = useState(''),
    [preview, setPreview] = useState<(typeof samples)[number]>()
  async function tryExample(x: (typeof samples)[number]) {
    if (busy) return
    setBusy(x.id)
    try {
      const img = await prepare(await (await fetch('samples/' + x.id + '.webp')).blob())
      const it = newItem({ title: x.title, url: '', author: 'Refloupe', source: '练习作品' }, [img])
      it.tags = [x.topic]
      it.example = x.id
      if (x.id === 'orbit')
        it.reports = [
          {
            mode: 'quick',
            lens: '综合',
            created: it.created,
            project: '给吉他初学者练习和弦转换的指板训练页，显示本轮目标与开始练习。',
            inputs: [x.title],
            frameIds: [img.id],
            result: await (await fetch('samples/orbit.json')).json(),
          },
        ]
      const r = await add(it, [img])
      go('item/' + r.id)
      notify(r.duplicate ? '已打开收藏中的样例' : '样例已存入灵感库，可随时删除')
    } catch (e) {
      notify(readable(e))
    } finally {
      setBusy('')
    }
  }
  return (
    <div className="starter">
      <div className="intro">
        <div className="intro-mark">
          <div className="slit" />
          <i />
          <b />
          <i />
        </div>
        <div>
          <h2>遇到好设计，先收藏起来。</h2>
          <p>在这些网站把鼠标移到作品上，点击「收藏灵感」。其他网页可以用插件框选。</p>
          <div className="sites">
            {sourceNames.map((name) => (
              <External className="site-link" key={name} href={home[name]}>
                <Mark name={name} />
                {name}
              </External>
            ))}
          </div>
        </div>
      </div>
      <div className="section-title">
        <h3>拿一件作品试试</h3>
        <span>点击预览，喜欢再收藏</span>
      </div>
      <div className="gallery-grid examples">
        {samples.map((x) => (
          <button disabled={!!busy} className="card sample" key={x.id} onClick={() => setPreview(x)}>
            <div className="frame">
              <img alt="" src={'samples/' + x.id + '.webp'} />
              <span className="quick-add">{busy === x.id ? <Loader /> : <ArrowUpRight />}</span>
            </div>
            <div className="card-info">
              <div>
                <h3>{x.title}</h3>
                <p>
                  {x.topic}
                  <em /> {x.desc}
                </p>
              </div>
              <ArrowUpRight />
            </div>
          </button>
        ))}
      </div>
      {preview && (
        <Dialog title={preview.title} close={() => setPreview(undefined)} wide busy={!!busy}>
          <img className="demo-img" src={'samples/' + preview.id + '.webp'} alt={preview.title} />
          <h3 className="demo-title">{preview.topic}</h3>
          <p className="body-copy">{preview.tip}</p>
          {preview.id === 'orbit' && (
            <p className="caption">
              可查看完整设计讲解、分层词汇及三种用途的 AI 提示词，打开示例不会消耗额度。
            </p>
          )}
          <div className="actions">
            <button className="btn" onClick={() => setPreview(undefined)} disabled={!!busy}>
              返回
            </button>
            <button className="btn solid" disabled={!!busy} onClick={() => tryExample(preview)}>
              {busy ? <Loader /> : <Plus />}加入收藏并打开
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
function exampleHash(ex: Example) {
  return ex.techniqueIndex !== undefined
    ? 'item/' + ex.item.id + '?report=' + ex.reportCreated + '&spot=' + ex.techniqueIndex
    : 'item/' + ex.item.id
}
function FlashcardVisual({ ex }: { ex: Example }) {
  const { s, href } = useShot(ex.frameId || ex.item.cover.id)
  const src = href || ex.item.cover.thumb
  const spot = ex.spot && ex.spot.image > 0 ? ex.spot : undefined
  const hasBox = !!(spot?.w && spot?.h)
  return (
    <div className="flashcard-visual">
      <div className="flashcard-frame" style={s ? { aspectRatio: String(s.width / s.height) } : undefined}>
        <img src={src} alt={ex.item.title} />
        {spot &&
          (hasBox ? (
            <span
              className="art-pin art-box"
              aria-hidden="true"
              style={{
                left: Math.max(0, Math.min(96, spot.x - spot.w! / 2)) + '%',
                top: Math.max(0, Math.min(96, spot.y - spot.h! / 2)) + '%',
                width: Math.max(4, spot.w!) + '%',
                height: Math.max(4, spot.h!) + '%',
              }}
            />
          ) : (
            <span className="art-pin" aria-hidden="true" style={{ left: spot.x + '%', top: spot.y + '%' }} />
          ))}
      </div>
    </div>
  )
}
function Notebook({ items, notify }: { items: Item[]; notify: Notice }) {
  const entries = glossary(items)
  const [q, setQ] = useState('')
  const [layer, setLayer] = useState<string>('all')
  const [status, setStatus] = useState<'all' | 'learning' | 'mastered'>('all')
  const [mastered, setMastered] = useState<string[]>([])
  const [reviewing, setReviewing] = useState(false)
  const [cardMode, setCardMode] = useState<'term' | 'visual'>('term')
  const [cursor, setCursor] = useState(0)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    chrome.storage.local
      .get(masteredKey)
      .then((res) => {
        if (Array.isArray(res[masteredKey])) setMastered(res[masteredKey] as string[])
      })
      .catch(() => {})
  }, [])

  function toggleMastered(key: string) {
    const next = mastered.includes(key) ? mastered.filter((k) => k !== key) : [...mastered, key]
    setMastered(next)
    chrome.storage.local.set({ [masteredKey]: next }).catch(() => {})
  }

  const hasOther = entries.some((e) => e.layer === '其他')
  const layerTabs = ['all', ...layers, ...(hasOther ? ['其他'] : [])]
  const masteredSet = new Set(mastered)
  const masteredTotal = entries.filter((e) => masteredSet.has(e.key)).length
  const frequent = entries.filter((e) => e.examples.length >= 2).slice(0, 8)

  const visible = entries.filter((e) => {
    if (layer !== 'all' && e.layer !== layer) return false
    if (status === 'mastered' && !masteredSet.has(e.key)) return false
    if (status === 'learning' && masteredSet.has(e.key)) return false
    const needle = q.trim().toLowerCase()
    if (!needle) return true
    return (
      e.term +
      ' ' +
      e.meaning +
      ' ' +
      e.layer +
      ' ' +
      e.examples.map((x) => x.text + ' ' + x.item.title).join(' ')
    )
      .toLowerCase()
      .includes(needle)
  })

  const deck = visible
  const card = deck.length ? deck[cursor % deck.length] : undefined
  const visualEx = card ? card.examples.find((x) => x.spot && x.spot.image > 0) || card.examples[0] : undefined

  return (
    <div className="notebook">
      <div className="title-row">
        <h1>
          设计词汇 <span>{entries.length}</span>
        </h1>
        <div className="spacer" />
        {!!entries.length && (
          <button
            className={'btn small ' + (reviewing ? '' : 'solid')}
            onClick={() => {
              setReviewing(!reviewing)
              setCursor(0)
              setRevealed(false)
            }}
          >
            <RotateCcw />
            {reviewing ? '退出复习' : '抽卡复习'}
          </button>
        )}
      </div>
      <p>从收藏作品里积累的设计词库。按风格、手法、原则分层整理，跟 AI 沟通设计时可以直接取用。</p>
      {!entries.length ? (
        <div className="empty">
          <BookOpen />
          <h3>分析作品后，设计词汇会自动沉淀在这里</h3>
          <button className="btn" onClick={() => go('')}>
            前往收藏 <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          <div className="word-toolbar">
            <div className="word-filters" role="group" aria-label="按层级筛选">
              {layerTabs.map((t) => {
                const num = t === 'all' ? entries.length : entries.filter((e) => e.layer === t).length
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={layer === t}
                    className={'filter-pill' + (layer === t ? ' on' : '')}
                    onClick={() => {
                      setLayer(t)
                      setCursor(0)
                      setRevealed(false)
                    }}
                  >
                    {t === 'all' ? '全部' : t}
                    <small>{num}</small>
                  </button>
                )
              })}
            </div>
            <div className="word-filters" role="group" aria-label="按掌握状态筛选">
              {(
                [
                  ['all', '全部状态'],
                  ['learning', '学习中 ' + (entries.length - masteredTotal)],
                  ['mastered', '已掌握 ' + masteredTotal],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={status === id}
                  className={'filter-pill subtle' + (status === id ? ' on' : '')}
                  onClick={() => {
                    setStatus(id)
                    setCursor(0)
                    setRevealed(false)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {layer !== 'all' && layer in layerHints && (
            <p className="caption layer-tip">
              {layer}词：{layerHints[layer as keyof typeof layerHints]}
            </p>
          )}

          {reviewing && (
            <section className="flashcard" aria-label="词汇复习卡片">
              {!card ? (
                <div className="flashcard-empty">
                  <h3>当前筛选下的词汇已全部复习完</h3>
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      setStatus('all')
                      setCursor(0)
                      setRevealed(false)
                    }}
                  >
                    查看全部词汇
                  </button>
                </div>
              ) : (
                <>
                  <div className="flashcard-top">
                    <span className={'layer-badge layer-' + card.layer}>{card.layer}</span>
                    <div className="flashcard-modes" role="group" aria-label="抽卡模式">
                      <button
                        type="button"
                        aria-pressed={cardMode === 'term'}
                        onClick={() => {
                          setCardMode('term')
                          setRevealed(false)
                        }}
                      >
                        看词想图
                      </button>
                      <button
                        type="button"
                        aria-pressed={cardMode === 'visual'}
                        onClick={() => {
                          setCardMode('visual')
                          setRevealed(false)
                        }}
                      >
                        看图认手法
                      </button>
                    </div>
                    <small>
                      {(cursor % deck.length) + 1} / {deck.length}
                    </small>
                  </div>
                  {cardMode === 'term' ? (
                    <>
                      <h2>{card.term}</h2>
                      {!revealed ? (
                        <div className="flashcard-ask">
                          <p>先想一想：这个词描述的是什么感觉或做法？在你的收藏里哪件作品用到了它？</p>
                          <button className="btn solid small" onClick={() => setRevealed(true)}>
                            看解释与例图
                          </button>
                        </div>
                      ) : (
                        <div className="flashcard-answer">
                          <p className="flashcard-meaning">{card.meaning}</p>
                          <div className="term-examples">
                            {card.examples.map((ex, j) => (
                              <button
                                key={j}
                                type="button"
                                className="term-example"
                                onClick={() => go(exampleHash(ex))}
                              >
                                <img src={ex.item.cover.thumb} alt="" />
                                <div>
                                  <strong>{ex.item.title} ↗</strong>
                                  {ex.text && <p>{ex.text}</p>}
                                </div>
                              </button>
                            ))}
                          </div>
                          <div className="flashcard-actions">
                            <button
                              type="button"
                              className={'btn small ' + (masteredSet.has(card.key) ? '' : 'solid')}
                              onClick={() => {
                                toggleMastered(card.key)
                                if (status === 'all') setCursor(cursor + 1)
                                setRevealed(false)
                              }}
                            >
                              <Check />
                              {masteredSet.has(card.key) ? '放回学习中' : '我已掌握'}
                            </button>
                            <button
                              type="button"
                              className="btn small"
                              onClick={() => {
                                setCursor(cursor + 1)
                                setRevealed(false)
                              }}
                            >
                              下一个 <ChevronRight />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {visualEx && <FlashcardVisual ex={visualEx} />}
                      {!revealed ? (
                        <div className="flashcard-ask">
                          <p>看高亮位置或例图：这里体现了哪一种设计风格、手法或原则？</p>
                          <button className="btn solid small" onClick={() => setRevealed(true)}>
                            看答案与词条
                          </button>
                        </div>
                      ) : (
                        <div className="flashcard-answer">
                          <h2>{card.term}</h2>
                          <p className="flashcard-meaning">{card.meaning}</p>
                          {visualEx?.text && <p className="caption">在这张图里：{visualEx.text}</p>}
                          <div className="flashcard-actions">
                            <button
                              type="button"
                              className={'btn small ' + (masteredSet.has(card.key) ? '' : 'solid')}
                              onClick={() => {
                                toggleMastered(card.key)
                                if (status === 'all') setCursor(cursor + 1)
                                setRevealed(false)
                              }}
                            >
                              <Check />
                              {masteredSet.has(card.key) ? '放回学习中' : '我已掌握'}
                            </button>
                            <button
                              type="button"
                              className="btn small"
                              onClick={() => {
                                setCursor(cursor + 1)
                                setRevealed(false)
                              }}
                            >
                              下一个 <ChevronRight />
                            </button>
                            {visualEx && (
                              <button
                                type="button"
                                className="plain small"
                                onClick={() => go(exampleHash(visualEx))}
                              >
                                去作品中查看 <ArrowUpRight />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </section>
          )}

          {frequent.length > 0 && !reviewing && (
            <div className="frequent">
              <h3>收藏中反复出现的词</h3>
              <div className="chips">
                {frequent.map((s) => (
                  <button className="chip" key={s.key} onClick={() => setQ(s.key)}>
                    {s.term} · {s.examples.length} 件
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="search book-search">
            <Search />
            <input value={q} placeholder="查找设计词、释义或作品" onChange={(e) => setQ(e.target.value)} />
            {q && (
              <button className="icon" onClick={() => setQ('')} aria-label="清空词汇搜索">
                <X />
              </button>
            )}
          </div>
          {!visible.length && <p>没有找到匹配的词汇。</p>}
          {visible.map((entry) => {
            const done = masteredSet.has(entry.key)
            return (
              <article
                className={'term' + (done ? ' mastered' : '')}
                key={entry.key}
                onClick={() => go(exampleHash(entry.examples[0]))}
              >
                <div className="term-main">
                  <div className="term-head">
                    <div className="term-title-group">
                      <span className={'layer-badge layer-' + entry.layer}>{entry.layer}</span>
                      <h3>{entry.term}</h3>
                    </div>
                    <div className="term-tools" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="plain small"
                        title="复制词汇用于提示词"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(entry.term)
                            .then(() => notify('已复制 ' + entry.term))
                            .catch(() => notify(entry.term))
                        }
                      >
                        <Copy />
                        复制
                      </button>
                      <button
                        type="button"
                        aria-pressed={done}
                        className={'mastery-btn' + (done ? ' on' : '')}
                        onClick={() => toggleMastered(entry.key)}
                      >
                        <Check />
                        {done ? '已掌握' : '标记掌握'}
                      </button>
                    </div>
                  </div>
                  {entry.meaning && <p className="term-meaning">{entry.meaning}</p>}
                  <div className="term-examples">
                    {entry.examples.map((ex, j) => (
                      <button
                        type="button"
                        key={j}
                        className="term-example"
                        onClick={(e) => {
                          e.stopPropagation()
                          go(exampleHash(ex))
                        }}
                      >
                        <img src={ex.item.cover.thumb} alt="" />
                        <div>
                          <small>{ex.item.title} ↗</small>
                          {ex.text && <p>{ex.text}</p>}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            )
          })}
        </>
      )}
    </div>
  )
}
type Props = Library & {
  view: string
  notify: Notice
  linked: boolean
  settings: () => void
  addFiles: () => void
  combine: (items: Item[]) => void
  search: string
  setSearch: (s: string) => void
  resolvedTheme: ResolvedTheme
  toggleTheme: () => void
}
export function Gallery({
  items,
  folders,
  view,
  notify,
  linked,
  settings,
  addFiles,
  combine,
  search,
  setSearch,
  resolvedTheme,
  toggleTheme,
}: Props) {
  const [folderAction, setFolderAction] = useState<'new' | 'edit' | 'delete'>()
  const [drawer, setDrawer] = useState(false),
    [compact, setCompact] = useState(false)
  const [menu, setMenu] = useState(false),
    [filters, setFilters] = useState(false),
    [source, setSource] = useState(''),
    [sort, setSort] = useState('new')
  const [select, setSelect] = useState(false),
    [picked, setPicked] = useState<string[]>([])
  const query = useRef<HTMLInputElement>(null)
  const current = folders.find((f) => f.id === view)
  const title =
    view === 'examples' ? '练习作品' : current?.name || views.find((v) => v.id === view)?.name || '全部收藏'
  const count = (it: Item, v: string) =>
    v === 'all' ||
    (v === 'fav'
      ? it.favorite
      : v === 'review'
        ? it.reports.length > 0
        : v === 'queue'
          ? !it.reports.length
          : it.folder === v)
  const list = items.filter((it) =>
    count(it, current ? current.id : views.some((v) => v.id === view) ? view : 'all'),
  )
  const sources = [...new Set(list.map((x) => x.source))]
  const activeFilter = sources.includes(source) ? source : ''
  const shown = list
    .filter(
      (it) =>
        (!activeFilter || it.source === activeFilter) &&
        (!search.trim() ||
          [
            it.title,
            it.author,
            it.source,
            it.note,
            ...it.tags,
            ...it.reports.flatMap((r) => [
              r.result.direction,
              r.result.summary,
              r.project,
              ...(r.result.moods || []),
              ...r.result.keywords,
              ...r.result.techniques.map((t) => t.term),
            ]),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search.trim().toLowerCase())),
    )
    .sort((a, b) =>
      sort === 'new'
        ? b.created - a.created
        : sort === 'old'
          ? a.created - b.created
          : a.title.localeCompare(b.title, 'zh-CN'),
    )
  const chosen = picked.map((id) => items.find((it) => it.id === id)).filter((v): v is Item => !!v)
  const start = view === 'examples' || (view === 'all' && !items.length)
  const [waterfall, layout] = useState(() => localStorage.getItem('layout') === 'waterfall')
  const active = (id: string) => {
    setDrawer(false)
    setFilters(false)
    setMenu(false)
    setSearch('')
    setSource('')
    go(id === 'all' ? '' : id)
  }
  function toggle(it: Item) {
    if (picked.includes(it.id)) setPicked(picked.filter((x) => x !== it.id))
    else if (chosen.length < 6) setPicked([...picked, it.id])
    else notify('一次最多融合 6 件作品。')
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey) {
        e.preventDefault()
        query.current?.focus()
      }
      if (e.key === 'Escape') {
        if (menu || filters || drawer) {
          setMenu(false)
          setFilters(false)
          setDrawer(false)
        } else if (select) {
          setSelect(false)
          setPicked([])
        } else {
          setSearch('')
          query.current?.blur()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const nav = (id: string, icon: ReactNode, name: string, num?: number) => (
    <button className={'nav ' + (id === view ? 'active' : '')} key={id} onClick={() => active(id)}>
      {icon}
      <span>{name}</span>
      {num !== undefined && <small>{num}</small>}
    </button>
  )
  return (
    <div className={'app ' + (drawer ? 'drawer ' : '') + (compact ? 'compact' : '')}>
      {drawer && <button aria-label="关闭导航" className="veil" onClick={() => setDrawer(false)} />}
      <aside>
        <div className="side-head">
          <Brand />
          <div className="side-tools">
            <ThemeToggle resolved={resolvedTheme} onToggle={toggleTheme} />
            <button
              aria-label="收起导航"
              title="收起导航"
              className="icon"
              onClick={() => {
                if (drawer) setDrawer(false)
                else setCompact(true)
              }}
            >
              <PanelLeft />
            </button>
          </div>
        </div>
        <div className="side-scroll">
          <nav>
            {views.map((v) => nav(v.id, <v.icon />, v.name, items.filter((it) => count(it, v.id)).length))}
            {nav('terms', <BookOpen />, '设计词汇')}
            {nav('examples', <GraduationCap />, '练习作品')}
          </nav>
          <div className="nav-group">
            <h4>文件夹</h4>
            <button aria-label="新建文件夹" className="icon" onClick={() => setFolderAction('new')}>
              <Plus />
            </button>
          </div>
          {!folders.length && (
            <button className="nav new-folder" onClick={() => setFolderAction('new')}>
              <Folder />
              创建第一个文件夹
            </button>
          )}
          {[...folders]
            .sort((a, b) => a.created - b.created)
            .map((f) => nav(f.id, <Folder />, f.name, items.filter((it) => it.folder === f.id).length))}
          <div className="nav-group">
            <h4>去找灵感</h4>
          </div>
          {sourceNames.map((s) => (
            <a className="nav site-row" key={s} href={home[s]} target="_blank" rel="noopener noreferrer">
              <Mark name={s} />
              {s}
              <ArrowUpRight />
            </a>
          ))}
        </div>
        <div className="side-foot">
          <button className="nav" onClick={settings}>
            <Settings2 />
            <span>设置</span>
            <span className={'dot-label ' + (linked ? 'online' : '')}>{linked ? 'AI 已设置' : '连接 AI'}</span>
          </button>
        </div>
      </aside>
      <main className="content">
        <header className="top">
          <button
            className="icon show-nav"
            aria-label="打开导航"
            onClick={() => {
              setCompact(false)
              if (window.matchMedia('(max-width: 900px)').matches) setDrawer(true)
            }}
          >
            <Menu />
          </button>
          {view !== 'terms' && view !== 'examples' && (
            <label className="search">
              <Search />
              <input
                ref={query}
                aria-label="搜索收藏"
                placeholder="搜索作品、作者、标签或设计风格"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search ? (
                <button className="icon" onClick={() => setSearch('')} aria-label="清空搜索">
                  <X />
                </button>
              ) : (
                <kbd>{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
              )}
            </label>
          )}
          <div className="spacer" />
          {items.length >= 2 && !start && view !== 'terms' && (
            <button
              className={'btn mix ' + (select ? 'selected' : '')}
              onClick={() => {
                setSelect(!select)
                setPicked([])
              }}
            >
              <Layers3 />
              {select ? '取消选择' : '融合分析'}
            </button>
          )}
          <button className="btn solid" onClick={addFiles}>
            <Plus />
            添加作品
          </button>
        </header>
        <div className="main-inner">
          {view === 'terms' ? (
            <Notebook items={items} notify={notify} />
          ) : (
            <>
              <div className="title-row">
                <h1>
                  {title}
                  {view !== 'examples' && <span>{shown.length}</span>}
                </h1>
                {current && (
                  <div className="relative">
                    <button className="icon" aria-label="管理文件夹" onClick={() => setMenu(!menu)}>
                      <Ellipsis />
                    </button>
                    {menu && (
                      <>
                        <button className="dismiss" onClick={() => setMenu(false)} aria-label="收起菜单" />
                        <div className="popover">
                          <button
                            onClick={() => {
                              setMenu(false)
                              setFolderAction('edit')
                            }}
                          >
                            <PenLine />
                            重命名
                          </button>
                          <button
                            onClick={() => {
                              setMenu(false)
                              setFolderAction('delete')
                            }}
                          >
                            <Trash2 />
                            删除文件夹
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <div className="spacer" />
                {!start && list.length > 0 && (
                  <>
                    <label className="sort">
                      <ArrowDownWideNarrow />
                      <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value)}>
                        <option value="new">最新收藏</option>
                        <option value="old">最早收藏</option>
                        <option value="title">按名称</option>
                      </select>
                      <ChevronDown />
                    </label>
                    <button
                      className="icon layout-choice"
                      title={waterfall ? '切换为等高网格' : '切换为瀑布流'}
                      aria-label={waterfall ? '切换为等高网格' : '切换为瀑布流'}
                      onClick={() => {
                        layout(!waterfall)
                        localStorage.setItem('layout', waterfall ? 'grid' : 'waterfall')
                      }}
                    >
                      {waterfall ? <LayoutGrid /> : <Columns3 />}
                    </button>
                    <button
                      className={'icon ' + (filters || activeFilter ? 'chosen' : '')}
                      title="按来源筛选"
                      aria-label="按来源筛选"
                      onClick={() => setFilters(!filters)}
                    >
                      <SlidersHorizontal />
                    </button>
                  </>
                )}
              </div>
              {!start && (filters || activeFilter) && (
                <div className="filters">
                  {['', ...sources].map((s) => (
                    <button
                      key={s}
                      className={'chip ' + (activeFilter === s ? 'chosen' : '')}
                      onClick={() => setSource(s)}
                    >
                      {s || '不限来源'}
                    </button>
                  ))}
                </div>
              )}
              {start ? (
                <Starters notify={notify} />
              ) : !shown.length ? (
                <div className="empty">
                  {search || activeFilter ? (
                    <Search />
                  ) : view === 'fav' ? (
                    <Heart />
                  ) : view === 'review' ? (
                    <Sparkles />
                  ) : current ? (
                    <Folder />
                  ) : (
                    <Images />
                  )}
                  <h3>
                    {search || activeFilter
                      ? '没有找到匹配的作品'
                      : view === 'fav'
                        ? '喜欢的作品会收在这里'
                        : view === 'queue'
                          ? '收藏的作品都已分析'
                          : view === 'review'
                            ? '分析后的作品会出现在这里'
                            : current
                              ? '文件夹里还没有作品'
                              : '还没有收藏'}
                  </h3>
                  {search || activeFilter ? (
                    <button
                      className="btn"
                      onClick={() => {
                        setSearch('')
                        setSource('')
                      }}
                    >
                      清除筛选
                    </button>
                  ) : (
                    <button className="btn" onClick={() => (current ? addFiles() : active('all'))}>
                      {current ? '添加作品' : '查看全部收藏'}
                      <ChevronRight />
                    </button>
                  )}
                </div>
              ) : (
                <div className={'gallery-grid' + (waterfall ? ' waterfall' : '')}>
                  {shown.map((it) => (
                    <article
                      className={'card ' + (select && picked.includes(it.id) ? 'picked' : '')}
                      key={it.id}
                    >
                      <button
                        className="card-open"
                        aria-label={(select ? '选择 ' : '查看 ') + it.title}
                        onClick={() => (select ? toggle(it) : go('item/' + it.id))}
                      >
                        <div className={'frame ' + (it.cover.height > it.cover.width ? 'vertical' : '')}>
                          <img
                            src={it.cover.thumb}
                            loading="lazy"
                            alt=""
                            style={{ aspectRatio: String(it.cover.width / it.cover.height) }}
                          />
                          {it.shots.length > 1 && (
                            <span className="qty">
                              <Images />
                              {it.shots.length}
                            </span>
                          )}
                          {!!it.reports.length && (
                            <span className="done">
                              <Sparkles />
                              已分析
                            </span>
                          )}
                        </div>
                        <div className="card-info">
                          <div>
                            <h3>{it.title}</h3>
                            <p>
                              <Mark name={it.source} />
                              {it.source}
                              {it.author && (
                                <>
                                  <em />
                                  {it.author}
                                </>
                              )}
                            </p>
                          </div>
                          <time>{fmt(it.created)}</time>
                        </div>
                      </button>
                      {select ? (
                        <span className="select-box">{picked.includes(it.id) && <Check />}</span>
                      ) : (
                        <button
                          aria-label={it.favorite ? '取消最爱' : '加入最爱'}
                          className={'star ' + (it.favorite ? 'saved' : '')}
                          onClick={() =>
                            edit(it.id, { favorite: !it.favorite }).catch((e) => notify(readable(e)))
                          }
                        >
                          <Heart fill={it.favorite ? 'currentColor' : 'none'} />
                        </button>
                      )}
                      {it.tags.length > 0 && (
                        <div className="card-tags">
                          {it.tags.slice(0, 4).map((tag) => (
                            <button onClick={() => setSearch(tag)} key={tag}>
                              #{tag}
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        {select && (
          <div className="selection-bar">
            <AlignJustify />
            <strong>已选 {chosen.length} / 6</strong>
            <button className="btn small" disabled={chosen.length < 2} onClick={() => combine(chosen)}>
              下一步
              <ArrowRight />
            </button>
            <button
              aria-label="退出多选"
              className="icon"
              onClick={() => {
                setSelect(false)
                setPicked([])
              }}
            >
              <X />
            </button>
          </div>
        )}
      </main>
      {folderAction === 'delete' && current && (
        <Confirm
          title="删除文件夹？"
          label="删除文件夹"
          description="里面的作品会回到「全部收藏」，图片和分析报告都会保留。"
          close={() => setFolderAction(undefined)}
          notify={notify}
          confirm={async () => {
            await deleteFolder(current.id)
            active('all')
          }}
        />
      )}
      {(folderAction === 'edit' || folderAction === 'new') && (
        <FolderForm
          current={folderAction === 'edit' ? current : undefined}
          close={() => setFolderAction(undefined)}
          done={(folder) => {
            setFolderAction(undefined)
            active(folder.id)
          }}
        />
      )}
    </div>
  )
}
