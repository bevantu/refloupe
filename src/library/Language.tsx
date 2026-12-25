import { useState } from 'react'
import { type Preferences } from '../../bridge/models.mjs'
import {
  ArrowDownToLine,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Compass,
  Crosshair,
  Lightbulb,
  ListChecks,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import {
  detailNames,
  dimensions,
  imagePrompt,
  isLesson,
  layerHints,
  layers,
  projectPrompt,
  specPrompt,
  stylePrompt,
  uiPrompt,
} from '../../bridge/contract.mjs'
import { adaptProject, axisNames } from '../shared/analysis.ts'
import { download } from '../shared/backup.ts'
import { saveAdaptation } from '../shared/db.ts'
import { activeRoute } from '../shared/preferences.ts'
import {
  readable,
  type Analysis,
  type Axis,
  type DetailKey,
  type Item,
  type Layer,
  type Notice,
  type Report,
} from '../shared/model.ts'
import { Measurements } from './Measurements.tsx'
import { CopyButton, go, Loader } from './common.tsx'

const detailKeys = Object.keys(detailNames) as DetailKey[]

export function Rules({ report }: { report: Report }) {
  const [expanded, set] = useState<Axis[]>([])
  const all = expanded.length === axisNames.length
  if (!report.language) return null
  return (
    <div className="language">
      <div className="panel-title">
        <h3>设计语言（旧版十维度）</h3>
        <button className="plain small" onClick={() => set(all ? [] : axisNames)}>
          {all ? '全部收起' : '全部展开'}
        </button>
      </div>
      {axisNames.map((k, i) => {
        const f = report.language![k]
        const open = expanded.includes(k)
        return (
          <div key={k} className={'rule' + (open ? ' expanded' : '')}>
            <button
              aria-expanded={open}
              aria-controls={'facet-' + k}
              onClick={() => set(open ? expanded.filter((t) => t !== k) : [...expanded, k])}
            >
              <span>{String(i + 1).padStart(2, '0')}</span>
              {dimensions[k]}
              <ChevronDown />
            </button>
            <dl id={'facet-' + k} hidden={!open}>
              <dt>原图可见</dt>
              <dd>{f.observed}</dd>
              <dt>估算与判断</dt>
              <dd>{f.estimate}</dd>
              <dt>复用规则</dt>
              <dd>{f.rule}</dd>
            </dl>
          </div>
        )
      })}
      <section>
        <h3>最容易走样的地方</h3>
        <ul>
          {report.boundaries?.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function LessonView({
  item,
  analysis,
  notify,
  marked,
  mark,
  onInspect,
}: {
  item: Item
  analysis: Analysis
  notify: Notice
  marked: number
  mark: (index: number) => void
  onInspect?: (frameId?: string) => void
}) {
  const [showDetails, setShowDetails] = useState(false)
  const [showSteps, setShowSteps] = useState(false)
  const [showMeasures, setShowMeasures] = useState(false)
  const r = analysis.result
  const words = r.vocabulary || []
  const hasInspectFrames = !!(analysis.frameIds?.length || analysis.measures?.length)
  const validFrames = new Set([...item.shots, ...(analysis.frameIds || [])])
  return (
    <div className="lesson">
      <div className="glance">
        <div className="glance-row">
          <span className="glance-label">它像什么</span>
          <strong>{r.looksLike}</strong>
        </div>
        {!!r.moods?.length && (
          <div className="glance-row">
            <span className="glance-label">画面情绪</span>
            <div className="mood-tags">
              {r.moods.map((m, i) => (
                <span key={i} className="mood-tag">
                  {m}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <section>
        <h3>
          <Lightbulb />
          关键手法
        </h3>
        <div className="technique-list">
          {r.techniques.map((t, i) => {
            const fid = t.spot && t.spot.image > 0 ? (analysis.frameIds?.[t.spot.image - 1] ?? '') : ''
            const canPin = !!fid && validFrames.has(fid)
            return (
              <article key={i} className={'technique-card' + (marked === i ? ' active' : '')}>
                <div className="technique-head">
                  <h4>
                    <span className="tech-num">{String(i + 1).padStart(2, '0')}</span>
                    {t.term}
                  </h4>
                  {canPin && (
                    <button
                      className="pin-toggle"
                      aria-pressed={marked === i}
                      aria-label={'查看位置 ' + t.term}
                      onClick={() => mark(marked === i ? -1 : i)}
                    >
                      <Crosshair />
                      {marked === i ? '收起标记' : '看位置'}
                    </button>
                  )}
                </div>
                <dl className="tech-points">
                  <div>
                    <dt>怎么做的</dt>
                    <dd>{t.meaning}</dd>
                  </div>
                  {t.why && (
                    <div>
                      <dt>为什么好</dt>
                      <dd>{t.why}</dd>
                    </div>
                  )}
                  {t.without && (
                    <div>
                      <dt>如果不这样</dt>
                      <dd>{t.without}</dd>
                    </div>
                  )}
                  {t.when && (
                    <div>
                      <dt>什么时候能用</dt>
                      <dd>{t.when}</dd>
                    </div>
                  )}
                </dl>
                <p className="tech-evidence">
                  <span>在图里：</span>
                  {t.evidence}
                </p>
              </article>
            )
          })}
        </div>
      </section>

      {!!words.length && (
        <section className="vocab-section">
          <div className="panel-title">
            <h3>
              <BookOpen />
              本次学到的词
            </h3>
            <button className="plain small" onClick={() => go('terms')}>
              个人词库
              <ArrowUpRight />
            </button>
          </div>
          <p className="caption">点任意词条即可复制，跟 AI 描述设计时直接能用。</p>
          <div className="vocab-groups">
            {layers.map((layer) => {
              const group = words.filter((w) => w.layer === layer)
              if (!group.length) return null
              return (
                <div key={layer} className="vocab-group">
                  <div className="vocab-group-head">
                    <span className={'layer-badge layer-' + layer}>{layer}</span>
                    <small>{layerHints[layer as Layer]}</small>
                  </div>
                  <div className="vocab-items">
                    {group.map((w, i) => (
                      <button
                        key={i}
                        type="button"
                        className="vocab-item"
                        title="点击复制词汇"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(w.term)
                            .then(() => notify('已复制 ' + w.term))
                            .catch(() => notify(w.term))
                        }
                      >
                        <strong>{w.term}</strong>
                        <span>{w.meaning}</span>
                        {w.example && <em>在这张图里：{w.example}</em>}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {r.practice && (
        <section className="practice-box">
          <h3>
            <Compass />
            小练习
          </h3>
          <p>{r.practice}</p>
        </section>
      )}

      <div className="fold-group">
        <div className={'fold' + (showSteps ? ' open' : '')}>
          <button
            type="button"
            className="fold-toggle"
            aria-expanded={showSteps}
            onClick={() => setShowSteps(!showSteps)}
          >
            <ListChecks />
            <span>自己从零动手做（{r.steps.length} 步）</span>
            <ChevronDown />
          </button>
          {showSteps && (
            <div className="fold-body">
              <ol>
                {r.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className={'fold' + (showDetails ? ' open' : '')}>
          <button
            type="button"
            className="fold-toggle"
            aria-expanded={showDetails}
            onClick={() => setShowDetails(!showDetails)}
          >
            <SlidersHorizontal />
            <span>专业细节、避坑与待验证</span>
            <ChevronDown />
          </button>
          {showDetails && (
            <div className="fold-body">
              {r.details && (
                <dl className="detail-dl">
                  {detailKeys.map((k) => (
                    <div key={k}>
                      <dt>{detailNames[k]}</dt>
                      <dd>{r.details![k]}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {!!r.avoid?.length && (
                <div className="avoid-block">
                  <h4>
                    <TriangleAlert />
                    别这样做
                  </h4>
                  <ul>
                    {r.avoid.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="caution-block">
                <h4>推测与待验证</h4>
                <p>{r.caution}</p>
              </div>
            </div>
          )}
        </div>

        {hasInspectFrames && (
          <div className={'fold' + (showMeasures ? ' open' : '')}>
            <button
              type="button"
              className="fold-toggle"
              aria-expanded={showMeasures}
              onClick={() => {
                mark(-1)
                setShowMeasures(!showMeasures)
              }}
            >
              <Ruler />
              <span>原图检查与标尺（量距 · 吸管对比度 · 网格）</span>
              <ChevronDown />
            </button>
            {showMeasures && (
              <div className="fold-body">
                <Measurements analysis={analysis} notify={notify} onExpand={onInspect} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export type PromptKind = 'ui' | 'image' | 'spec' | 'project'

export function Prompts({
  item,
  analysis,
  prefs,
  settings,
  refresh,
  notify,
  reanalyze,
  draft,
  change,
  kind,
  setKind,
}: {
  item: Item
  analysis: Analysis
  prefs: Preferences
  settings: () => void
  refresh: () => Promise<void>
  notify: Notice
  reanalyze: (draft?: string) => void
  draft: string
  change: (value: string) => void
  kind: PromptKind
  setKind: (value: PromptKind) => void
}) {
  const r = analysis.result
  const lesson = isLesson(r)
  const spec = specPrompt(r)
  const [adapting, setAdapting] = useState(false)
  const [adaptErr, setAdaptErr] = useState('')
  const trimmed = draft.trim()
  const savedAdaptation = (analysis.adaptations || []).find((a) => a.project.trim() === trimmed)
  const matchInitial = !!trimmed && trimmed === analysis.project.trim() && !!r.application?.trim()
  const matchedApplication = savedAdaptation?.application || (matchInitial ? r.application || '' : '')
  const match = !!matchedApplication.trim()
  const baseUi = lesson ? uiPrompt(r) : r.language ? stylePrompt(r) : r.prompt

  const prompt =
    !lesson && !r.language
      ? r.prompt
      : kind === 'image' && lesson
        ? imagePrompt(r)
        : kind === 'spec' && lesson && spec
          ? spec
          : kind === 'project'
            ? !trimmed
              ? ''
              : lesson
                ? projectPrompt(
                    match ? { ...r, application: matchedApplication } : { ...r, application: '' },
                    draft,
                  )
                : matchInitial
                  ? projectPrompt(r, draft)
                  : '【我的项目】' + trimmed + '\n\n' + baseUi
            : baseUi

  const title =
    !lesson && !r.language
      ? '旧版提示词'
      : kind === 'project'
        ? '项目提示词'
        : kind === 'image' && lesson
          ? '图像提示词'
          : kind === 'spec' && lesson && spec
            ? '精修规范'
            : lesson
              ? '界面提示词'
              : '通用设计语言'

  const savedProjects = [
    ...(analysis.project && r.application ? [{ project: analysis.project, application: r.application }] : []),
    ...(analysis.adaptations || []).filter((a) => a.project.trim() !== analysis.project.trim()),
  ]

  async function runAdapt() {
    if (!trimmed || adapting) return
    const route = activeRoute(prefs, 'quick') || activeRoute(prefs, 'deep')
    if (!route) {
      notify('请先在大模型设置中选择可用模型。')
      settings()
      return
    }
    setAdapting(true)
    setAdaptErr('')
    try {
      const result = await adaptProject(r, trimmed, route)
      await saveAdaptation(item.id, analysis.created, result)
      await refresh()
      notify('已生成专属落地写法')
    } catch (e) {
      setAdaptErr(readable(e))
    } finally {
      setAdapting(false)
    }
  }

  return (
    <>
      {(lesson || r.language) && (
        <div className="prompt-switch" aria-label="提示词类型">
          <button aria-pressed={kind === 'ui'} onClick={() => setKind('ui')}>
            {lesson ? '界面 AI' : '通用设计语言'}
          </button>
          {lesson && (
            <button aria-pressed={kind === 'image'} onClick={() => setKind('image')}>
              图像 AI
            </button>
          )}
          {lesson && spec && (
            <button aria-pressed={kind === 'spec'} onClick={() => setKind('spec')}>
              精修规范
            </button>
          )}
          <button aria-pressed={kind === 'project'} onClick={() => setKind('project')}>
            {analysis.project || analysis.adaptations?.length ? '项目提示词' : '带入我的项目'}
          </button>
        </div>
      )}
      {lesson && kind === 'ui' && (
        <p className="caption">适合发给 v0、Lovable、Cursor、ChatGPT 等生成界面或网页，重气质、不绑死像素。</p>
      )}
      {lesson && kind === 'image' && (
        <p className="caption">适合发给 Midjourney、即梦等图像生成工具的英文风格短语。</p>
      )}
      {lesson && kind === 'spec' && (
        <p className="caption">
          基于原图量测提取的比例规范与 CSS Design Tokens，适合发给 Cursor、Claude 等精确还原。
        </p>
      )}
      {kind === 'project' && (lesson || r.language) && (
        <div className="project-box">
          <label className="field">
            我的项目
            <textarea
              value={draft}
              maxLength={1600}
              rows={3}
              placeholder="写下已有功能、内容和设计目标"
              onChange={(e) => {
                setAdaptErr('')
                change(e.target.value)
              }}
            />
            <small>
              {match
                ? '已结合你的需求给出专属落地写法。'
                : '这里会把你的需求与参考风格组合在一起，仅本机拼接，不消耗额度。'}
            </small>
          </label>
          {lesson && (
            <div className="adapt-bar">
              <button
                type="button"
                className="btn small"
                disabled={!trimmed || adapting}
                onClick={() => void runAdapt()}
              >
                {adapting ? <Loader /> : <Sparkles />}
                {adapting ? '正在生成专属写法…' : 'AI 生成专属落地写法（不重传原图）'}
              </button>
            </div>
          )}
          {!!savedProjects.length && (
            <div className="chips adapt-chips">
              {savedProjects.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  className={'chip' + (p.project.trim() === trimmed ? ' chosen' : '')}
                  onClick={() => change(p.project)}
                >
                  {p.project.slice(0, 22)}
                </button>
              ))}
            </div>
          )}
          {adaptErr && (
            <p className="error msg" role="alert">
              {adaptErr}
            </p>
          )}
        </div>
      )}
      {!lesson && !r.language && (
        <p className="caption">这份历史提示词可能包含原作业务。再次分析可生成新的设计讲解与三种提示词。</p>
      )}
      {prompt && (
        <section className="prompt-section">
          <div className="panel-title">
            <button
              className="plain small"
              onClick={() =>
                download(
                  prompt + '\n',
                  kind === 'spec' ? 'Design-Tokens.txt' : title + '.txt',
                  'text/plain;charset=utf-8',
                )
              }
            >
              <ArrowDownToLine />
              导出{title}
            </button>
            <CopyButton key={title} value={prompt} notify={notify} primary>
              复制提示词
            </CopyButton>
          </div>
          <p className="prompt">{prompt}</p>
        </section>
      )}
      <section>
        <div className="panel-title">
          <h3>{lesson ? '可组合的设计词汇' : '设计关键词'}</h3>
          <CopyButton value={r.keywords.join(', ')} notify={notify}>
            复制词汇
          </CopyButton>
        </div>
        {lesson && r.vocabulary?.length ? (
          <div className="chips">
            {r.vocabulary.map((w, i) => (
              <button
                className="chip"
                title={w.meaning}
                key={i}
                onClick={() =>
                  navigator.clipboard
                    .writeText(w.term)
                    .then(() => notify('已复制 ' + w.term))
                    .catch(() => notify(w.term))
                }
              >
                <b className={'chip-layer layer-' + w.layer}>{w.layer}</b>
                {w.term}
              </button>
            ))}
          </div>
        ) : (
          <div className="chips">
            {r.keywords.map((k, i) => (
              <button
                className="chip"
                title="复制关键词"
                key={i}
                onClick={() =>
                  navigator.clipboard
                    .writeText(k)
                    .then(() => notify('已复制 ' + k))
                    .catch(() => notify(k))
                }
              >
                {k}
              </button>
            ))}
          </div>
        )}
      </section>
      <button className="plain" onClick={() => reanalyze(kind === 'project' ? draft : '')}>
        <Sparkles />
        重新分析并应用到项目
      </button>
    </>
  )
}
