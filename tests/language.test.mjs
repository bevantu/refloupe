import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  adapt,
  adaptBrief,
  brief,
  compareBrief,
  compileAdaptation,
  compileComparison,
  compileReport,
  dimensions,
  imagePrompt,
  isLesson,
  isReport,
  projectPrompt,
  schema,
  specPrompt,
  stylePrompt,
  uiPrompt,
  validMeasures,
} from '../bridge/contract.mjs'
import { validate } from '../bridge/host.mjs'
import { glossary, keyOf } from '../src/shared/words.ts'

// The report formatters import the browser database. Avoid opening a live cross-tab channel in Node.
const channel = mock.method(globalThis, 'BroadcastChannel', EventTarget)
const { designText, manualBrief } = await import('../src/shared/analysis.ts')
channel.mock.restore()

const sample = JSON.parse(await readFile(new URL('../public/samples/orbit.json', import.meta.url), 'utf8'))
const project = '吉他初学者指板练习'
const params = { mode: 'deep', lens: '综合', project: '', amount: 1 }
const item = { id: 'it-1', title: '唱片海报', cover: { palette: ['#FF5828'], thumb: '' } }
function response() {
  const data = structuredClone(sample)
  return Object.fromEntries(schema.required.map((key) => [key, data[key]]))
}

test('teaching report compiles prompt purposes, extraSpots, precision spec and deduplicated vocabulary', () => {
  const data = response()
  data.vocabulary.push({ ...data.vocabulary[0], term: '瑞士国际主义 (Swiss Style)' })
  data.techniques[0].extraSpots = [
    data.techniques[0].spot, // duplicate of primary spot should be dropped
    { image: 1, x: 20, y: 40, w: 30, h: 30 },
    { image: 9, x: 10, y: 10, w: 10, h: 10 }, // out-of-range image should be dropped
    { image: 1, x: 60, y: 70, w: 20, h: 20 },
  ]
  data.prompts.spec = ':root { --bg: #FF5828; }'
  const general = compileReport(data, { project: '  ', amount: 1, precise: false })
  const custom = compileReport(data, { project, amount: 1, precise: true })
  assert.ok(isLesson(general) && isReport(general))
  assert.equal(general.vocabulary.length, sample.vocabulary.length)
  assert.deepEqual(general.techniques[0].spot, { image: 1, x: 75, y: 58, w: 50, h: 82 })
  assert.equal(general.techniques[0].extraSpots.length, 2)
  assert.equal(general.techniques[2].spot, undefined)
  assert.equal(specPrompt(general), '')
  assert.equal(specPrompt(custom), ':root { --bg: #FF5828; }')
  assert.equal(general.application, '')
  assert.equal(uiPrompt(general), data.prompts.ui)
  assert.equal(imagePrompt(general), data.prompts.image)
  assert.doesNotMatch(uiPrompt(general), /黑胶|吉他|Orbit|指板/)
  assert.equal(projectPrompt(general, ''), '')

  // Without AI project guidance, local projectPrompt uses the generic adaptation instruction.
  const localApplied = projectPrompt(general, '花艺预约页')
  assert.ok(
    localApplied.includes('花艺预约页') &&
      localApplied.includes(adapt) &&
      localApplied.includes(uiPrompt(general)),
  )

  // With matching AI project guidance, projectPrompt includes the tailored application.
  const applied = projectPrompt(custom, project)
  for (const part of [project, data.application, uiPrompt(custom)]) assert.ok(applied.includes(part))
})

test('incomplete teaching fields fail validation cleanly while out-of-range spots drop safely', () => {
  const outOfRange = response()
  outOfRange.techniques[0].spot.image = 4
  const cleaned = compileReport(outOfRange, { amount: 1 })
  assert.equal(cleaned.techniques[0].spot, undefined)

  for (const edit of [
    (data) => (data.looksLike = ' '),
    (data) => (data.moods = []),
    (data) => (data.techniques[0].why = ''),
    (data) => (data.vocabulary[0].layer = '未知'),
    (data) => (data.details.type = '  '),
    (data) => (data.prompts.image = ''),
    (data) => (data.prompts.ui = ''),
    (data) => (data.practice = ''),
  ]) {
    const data = response()
    edit(data)
    assert.throws(() => compileReport(data, { project, amount: 1 }), /缺少/)
  }
})

test('word library normalizes bilingual terms bidirectionally and keeps terms across all reports', () => {
  assert.equal(keyOf('越界构图 Bleed Composition'), keyOf('越界构图 (Bleed)'))
  assert.equal(keyOf('Layered silhouettes / 剪影叠层'), keyOf('剪影叠层 Layered silhouettes'))
  assert.equal(keyOf('Swiss Style'), 'swissstyle')

  const olderDeepData = response()
  olderDeepData.vocabulary.push({
    term: 'Layered silhouettes / 剪影叠层',
    layer: '手法',
    meaning: '多层剪影营造纵深',
    example: '远近山脉层次叠压',
  })
  const olderDeep = compileReport(olderDeepData, { amount: 1 })

  const newerQuickData = response()
  newerQuickData.vocabulary = [
    {
      term: '越界构图 (Bleed)',
      layer: '手法',
      meaning: '让主体伸出边界',
      example: '卡片插画探出右缘',
    },
    {
      term: '留白呼吸感 Generous Whitespace',
      layer: '原则',
      meaning: '给重点留出安静空间',
      example: '标题四周大面积留空',
    },
  ]
  newerQuickData.techniques = [newerQuickData.techniques[0]]
  const newerQuick = compileReport(newerQuickData, { amount: 1 })

  const entries = glossary([
    {
      ...item,
      id: 'a',
      title: '作品 A',
      reports: [
        { ...params, mode: 'quick', inputs: ['A-quick'], frameIds: ['f1'], created: 20, result: newerQuick },
        { ...params, mode: 'deep', inputs: ['A-deep'], frameIds: ['f0'], created: 10, result: olderDeep },
      ],
    },
    {
      ...item,
      id: 'b',
      title: '作品 B',
      reports: [
        {
          ...params,
          inputs: ['B'],
          frameIds: ['f2'],
          created: 5,
          result: compileReport(
            {
              ...response(),
              vocabulary: [
                {
                  term: '剪影叠层 Layered silhouettes',
                  layer: '手法',
                  meaning: '多层轮廓营造空间感',
                  example: '山脊叠层',
                },
              ],
            },
            { amount: 1 },
          ),
        },
      ],
    },
  ])
  const bleed = entries.find((e) => e.key === '越界构图')
  assert.equal(bleed.layer, '手法')
  assert.equal(bleed.examples.length, 2)
  assert.equal(bleed.examples[0].reportCreated, 20)
  assert.equal(bleed.examples[0].techniqueIndex, 0)
  const layered = entries.find((e) => e.key === '剪影叠层')
  assert.ok(layered && layered.examples.length === 2)
  assert.ok(entries.some((e) => e.key === '留白呼吸感'))
})

test('adapt and compare requests validate payloads and compile structured responses', () => {
  const ctx = {
    summary: sample.summary,
    looksLike: sample.looksLike,
    uiPrompt: sample.prompts.ui,
    techniques: [{ term: '越界构图', meaning: '让主体伸出边界' }],
  }
  const adaptReq = validate({ type: 'adapt', project: '咖啡订阅落地页', context: ctx })
  assert.equal(adaptReq.type, 'adapt')
  assert.match(adaptBrief({ project: '咖啡订阅落地页', context: ctx }), /咖啡订阅落地页/)
  assert.equal(compileAdaptation({ application: ' 主图向右越界 ' }).application, '主图向右越界')
  assert.throws(() => compileAdaptation({ application: ' ' }))
  assert.throws(() => validate({ type: 'adapt', project: '', context: ctx }))
  assert.throws(() => validate({ type: 'adapt', project: 'x', images: ['/9j/'], context: ctx }))

  const compareReq = validate({
    type: 'compare',
    images: ['/9j/AA==', '/9j/AB=='],
    project: '咖啡页',
    context: ctx,
  })
  assert.equal(compareReq.type, 'compare')
  assert.match(compareBrief({ context: ctx, project: '咖啡页' }), /图 1.*图 2/)
  const comp = compileComparison({
    verdict: '主色对但卡片过多',
    matched: ['橙红主色一致'],
    drifts: [{ issue: '加了白卡片', why: '破坏纯底', fix: '去掉白底' }],
    fixPrompt: '去掉白色圆角卡片',
  })
  assert.equal(comp.drifts.length, 1)
  assert.throws(() => validate({ type: 'compare', images: ['/9j/AA=='], context: ctx }))
  assert.throws(() => compileComparison({ verdict: '', matched: [], drifts: [], fixPrompt: '' }))
})

const box = { x: 12, y: 8, w: 140, h: 50, hex: '#FF5728', radius: 15, confidence: '高' }
const frame = {
  width: 152,
  height: 128,
  swatches: [{ hex: box.hex, share: 53 }],
  boxes: [box, { ...box, y: 70, radius: null }],
}
const request = {
  ...params,
  type: 'analyze',
  palette: item.cover.palette,
  images: ['/9j/'],
  note: '',
  measures: [frame],
}
test('original-size bounds, radius, image count and optional deep measurements are enforced', () => {
  assert.ok(validMeasures([frame], 1))
  assert.equal(validMeasures([frame], 2), false)
  for (const change of [
    { x: 13 },
    { y: -1 },
    { w: 0 },
    { h: 4.5 },
    { radius: 26 },
    { radius: NaN },
    { hex: 'orange' },
  ]) {
    const measures = [{ ...frame, boxes: [{ ...box, ...change }] }]
    assert.equal(validMeasures(measures, 1), false)
    assert.throws(() => validate({ ...request, measures }))
  }
  assert.throws(() => validate({ ...request, mode: 'quick' }))
  const instructions = brief(validate(request).params)
  const { target, measurements } = JSON.parse(instructions.split('\n').at(-1))
  assert.equal(target, '')
  assert.deepEqual(measurements[0].boxes[0], [1, 12, 8, 140, 50, box.hex, 15, 30, '高'])
  assert.deepEqual(measurements[0].boxes[1].slice(6), [null, null, '高'])
  assert.match(instructions, /Design Tokens/)
  assert.doesNotMatch(brief(params), /measurements 是本机/)

  // Empty boxes (the new default) should omit boxes key cleanly while keeping Design Tokens guidance.
  const noBoxesFrame = { width: 1440, height: 1050, swatches: [{ hex: '#FF5828', share: 56 }], boxes: [] }
  assert.ok(validMeasures([noBoxesFrame], 1))
  const noBoxInstructions = brief(validate({ ...request, measures: [noBoxesFrame] }).params)
  const parsedNoBox = JSON.parse(noBoxInstructions.split('\n').at(-1))
  assert.equal(parsedNoBox.measurements[0].boxes, undefined)
  assert.match(noBoxInstructions, /Design Tokens/)
})

test('export formats teaching breakdown, precision spec, three prompts and legacy v1/v2 reports cleanly', () => {
  const data = response()
  data.prompts.spec = ':root { --bg: #FF5828; }'
  const result = compileReport(data, { precise: true })
  const report = { ...params, precise: true, inputs: ['海报'], measures: [frame], result }
  const text = designText(item, report)
  assert.match(text, /设计讲解[\s\S]*它像什么[\s\S]*关键手法[\s\S]*为什么好[\s\S]*如果不这样/)
  assert.match(text, /本次学到的词[\s\S]*小练习[\s\S]*专业细节/)
  assert.match(text, /140 × 50 .*15 px .*30%/)
  assert.match(text, /## 界面 AI 提示词[\s\S]*## 图像 AI 提示词[\s\S]*## 精修规范与 Design Tokens/)
  assert.doesNotMatch(text, /## 项目提示词/)

  const emptyBoxesReport = {
    ...report,
    measures: [{ width: 1440, height: 1050, swatches: [{ hex: '#FF5828', share: 56 }], boxes: [] }],
  }
  const emptyBoxesText = designText(item, emptyBoxesReport)
  assert.match(emptyBoxesText, /1440 × 1050 px/)
  assert.doesNotMatch(emptyBoxesText, /未识别出可靠的平涂区域/)

  const customResult = compileReport(response(), { project })
  const customText = designText(item, { ...report, project, result: customResult })
  assert.match(customText, /## 项目提示词[\s\S]*吉他初学者指板练习/)

  // Legacy v2 report (10 measured axes) remains readable
  const v2 = {
    summary: 'v2 摘要',
    direction: '方向',
    layout: '布局',
    aesthetics: '配色',
    ux: '交互',
    techniques: [{ term: '留白', meaning: '留出空间', evidence: '四周留空' }],
    steps: ['第一步'],
    keywords: ['留白'],
    caution: '待验证',
    language: Object.fromEntries(
      Object.keys(dimensions).map((k) => [k, { observed: '可见', estimate: '估计', rule: k + '规则' }]),
    ),
    boundaries: ['禁止过度阴影'],
    application: '应用说明',
    prompt: 'v2 提示词',
  }
  assert.ok(isReport(v2) && !isLesson(v2))
  assert.ok(stylePrompt(v2).includes('【形态与曲率】shape规则'))
  assert.match(designText(item, { ...params, inputs: ['海报'], result: v2 }), /通用设计语言提示词/)

  // Legacy v1 report remains readable
  const { language: _, boundaries: __, application: ___, ...v1 } = v2
  assert.ok(isReport(v1) && !isLesson(v1))
  assert.equal(projectPrompt(v1, project), '')
  const v1Text = designText(item, { ...params, inputs: ['海报'], result: v1 })
  assert.match(v1Text, /旧版[\s\S]*v2 提示词/)
})

test('manual instructions explain the teaching format and include spec only when requested', () => {
  const general = manualBrief(params)
  assert.match(general, /图像 AI 提示词[\s\S]*界面 AI 提示词/)
  assert.match(general, /不要假定目标项目/)
  assert.doesNotMatch(general, /10\. 项目提示词/)
  assert.doesNotMatch(general, /Design Tokens/)
  const withSpec = manualBrief({ ...params, precise: true, project }, ['色彩', '排版'])
  assert.match(withSpec, /10\. 精修规范与 Design Tokens/)
  assert.match(withSpec, /11\. 项目提示词/)
  assert.match(withSpec, /图 1 色彩 .*图 2 排版/)
  assert.ok(withSpec.endsWith(project))
})
