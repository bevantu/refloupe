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
import { prepare } from '../shared/image.ts'
import { frequency } from '../shared/analysis.ts'
import { home } from '../shared/sites.ts'
import { Brand, Confirm, Dialog, External, go, Loader, fmt } from './common.tsx'
import { FolderForm } from './Import.tsx'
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
    desc: '含快速分析示例',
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
      const it = newItem({ title: x.title, url: '', author: 'Design Lens', source: '练习作品' }, [img])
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
            <p className="caption">可对照通用设计语言和吉他练习项目的提示词，打开示例不会消耗额度。</p>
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
function Notebook({ items }: { items: Item[] }) {
  const summary = frequency(items)
    .filter((x) => x.count >= 2)
    .slice(0, 8)
  const [q, setQ] = useState('')
  const terms = items.flatMap((item) => item.reports[0]?.result.techniques.map((t) => ({ ...t, item })) || [])
  const visible = terms.filter((t) =>
    (t.term + t.meaning + t.evidence + t.item.title).toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <div className="notebook">
      <div className="title-row">
        <h1>
          设计词汇 <span>{terms.length}</span>
        </h1>
      </div>
      <p>从每件作品的最新报告里，回看设计技巧和它的实际用法。</p>
      {!terms.length ? (
        <div className="empty">
          <BookOpen />
          <h3>分析作品后，技巧会自动收录在这里</h3>
          <button className="btn" onClick={() => go('')}>
            前往收藏 <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          {summary.length > 0 && (
            <div className="frequent">
              <h3>收藏中反复出现的技巧</h3>
              <div className="chips">
                {summary.map((s) => (
                  <button className="chip" key={s.label} onClick={() => setQ(s.label.split(' ')[0])}>
                    {s.label} · {s.count} 件
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="search book-search">
            <Search />
            <input value={q} placeholder="查找术语或作品" onChange={(e) => setQ(e.target.value)} />
            {q && (
              <button className="icon" onClick={() => setQ('')} aria-label="清空词汇搜索">
                <X />
              </button>
            )}
          </div>
          {!visible.length && <p>没有找到对应的技巧。</p>}
          {visible.map((t, i) => (
            <button className="term" key={i} onClick={() => go('item/' + t.item.id)}>
              <img src={t.item.cover.thumb} alt="" />
              <div>
                <h3>{t.term}</h3>
                <p>{t.meaning}</p>
                <p>{t.evidence}</p>
                <small>{t.item.title} ↗</small>
              </div>
            </button>
          ))}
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
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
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
            <span className={'dot-label ' + (linked ? 'online' : '')}>{linked ? 'AI 已连接' : '连接 AI'}</span>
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
                <kbd>⌘ K</kbd>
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
            <Notebook items={items} />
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
