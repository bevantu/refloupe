import { useState } from 'react'
import { ArrowDownToLine, ChevronDown, Sparkles } from 'lucide-react'
import { dimensions, stylePrompt, projectPrompt } from '../../bridge/contract.mjs'
import { axisNames } from '../shared/analysis.ts'
import { download } from '../shared/backup.ts'
import type { Analysis, Axis, Notice, Report } from '../shared/model.ts'
import { CopyButton } from './common.tsx'

export function Rules({ report }: { report: Report }) {
  const [expanded, set] = useState<Axis[]>(['shape'])
  const all = expanded.length === axisNames.length
  if (!report.language) return null
  return (
    <div className="language">
      <div className="panel-title">
        <h3>设计语言</h3>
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

export function Prompts({
  analysis,
  notify,
  reanalyze,
  draft,
  change,
}: {
  analysis: Analysis
  notify: Notice
  reanalyze: (draft?: string) => void
  draft: string
  change: (value: string) => void
}) {
  const [projectMode, switchTo] = useState(false)
  const r = analysis.result
  const portable = r.language ? stylePrompt(r) : r.prompt
  const match = !!draft.trim() && draft.trim() === analysis.project.trim() && !!r.application?.trim()
  const prompt = !projectMode
    ? portable
    : match
      ? projectPrompt(r, draft)
      : draft.trim()
        ? '【我的项目】' + draft.trim() + '\n\n' + portable
        : ''
  const title = !r.language ? '旧版提示词' : projectMode ? '项目提示词' : '通用设计语言'
  return (
    <>
      {r.language && (
        <div className="prompt-switch" aria-label="提示词类型">
          <button aria-pressed={!projectMode} onClick={() => switchTo(false)}>
            通用设计语言
          </button>
          <button aria-pressed={projectMode} onClick={() => switchTo(true)}>
            {analysis.project ? '项目提示词' : '带入我的项目'}
          </button>
        </div>
      )}
      {projectMode && (
        <label className="field">
          我的项目
          <textarea
            value={draft}
            maxLength={1600}
            rows={3}
            placeholder="写下已有功能、内容和设计目标"
            onChange={(e) => change(e.target.value)}
          />
          <small>
            {match
              ? '已结合你的需求给出具体用法，通用规则保持独立。'
              : '这里将需求与现有规则拼在一起，仅本次使用，不消耗额度。'}
          </small>
        </label>
      )}
      {!r.language && (
        <p className="caption">这份历史提示词可能包含原作业务。再次分析可提取跨项目的设计语言。</p>
      )}
      {prompt && (
        <section className="prompt-section">
          <div className="panel-title">
            <button
              className="plain small"
              onClick={() => download(prompt + '\n', title + '.txt', 'text/plain;charset=utf-8')}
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
          <h3>设计关键词</h3>
          <CopyButton value={r.keywords.join(', ')} notify={notify}>
            复制关键词
          </CopyButton>
        </div>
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
      </section>
      <button className="plain" onClick={() => reanalyze(projectMode ? draft : '')}>
        <Sparkles />
        重新分析并应用到项目
      </button>
    </>
  )
}
