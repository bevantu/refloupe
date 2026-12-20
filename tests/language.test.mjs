import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  brief,
  compileReport,
  dimensions,
  isReport,
  projectPrompt,
  schema,
  stylePrompt,
  validMeasures,
} from '../bridge/contract.mjs'
import { validate } from '../bridge/host.mjs'

// The report formatters import the browser database. Avoid opening a live cross-tab channel in Node.
const channel = mock.method(globalThis, 'BroadcastChannel', EventTarget)
const { designText, manualBrief } = await import('../src/shared/analysis.ts')
channel.mock.restore()

const sample = JSON.parse(await readFile(new URL('../public/samples/orbit.json', import.meta.url), 'utf8'))
const project = '吉他初学者指板练习'
const params = { mode: 'deep', lens: '综合', project: '', amount: 1 }
const item = { title: '唱片海报', cover: { palette: ['#FF5728'] } }
function response() {
  const data = structuredClone(sample)
  data.sourceTerms = ['唱片', '吉他', 'Orbit']
  return Object.fromEntries(schema.required.map((key) => [key, data[key]]))
}

test('general instructions preserve all ten design rules without source or project content', () => {
  const data = response()
  data.summary = 'Orbit 唱片'
  const general = compileReport(data, { project: '  ' })
  const custom = compileReport(data, { project })
  assert.equal(Object.keys(dimensions).length, 10)
  for (const [axis, title] of Object.entries(dimensions)) {
    assert.ok(general.prompt.includes('【' + title + '】' + data.language[axis].rule))
  }
  for (const boundary of data.boundaries) assert.ok(general.prompt.includes(boundary))
  assert.equal(general.summary, data.summary)
  assert.equal(general.application, '')
  assert.equal(projectPrompt(general, project), '')
  assert.equal(projectPrompt(custom, ' '), '')
  assert.equal(general.prompt, stylePrompt(custom))
  assert.match(general.prompt, /横竖用同一个值/)
  assert.doesNotMatch(general.prompt, /唱片|吉他|Orbit|和弦|指板/)
  const applied = projectPrompt(custom, project)
  for (const part of [project, data.application, general.prompt]) assert.ok(applied.includes(part))
  assert.doesNotMatch(applied, /唱片|Orbit/)
})

test('source terms, project terms and invented products are blocked in portable fields', () => {
  for (const edit of [
    (data) => (data.language.shape.rule += '唱 片'),
    (data) => (data.language.interaction.rule += 'ＯrBＩt'),
    (data) => data.keywords.push('吉他'),
    (data) => data.boundaries.push('避免照抄唱片'),
    (data) => (data.language.art.rule = '设计一款电商软件'),
    (data) => (data.language.space.rule = 'Build an ecommerce app'),
    (data) => {
      data.sourceTerms = []
      data.language.component.rule = '把播放键放在右下角'
    },
    (data) => {
      data.sourceTerms = []
      data.language.interaction.rule = '点击加入购物车'
    },
  ]) {
    const data = response()
    edit(data)
    assert.throws(() => compileReport(data, { project }), /拦截/)
  }
})

test('a partial report, absent project guidance or a pin on an unsubmitted image fails', () => {
  for (const edit of [
    (data) => delete data.language.shape,
    (data) => (data.language.color.observed = '  '),
    (data) => delete data.language.type.estimate,
    (data) => (data.language.graphic.rule = ''),
    (data) => delete data.sourceTerms,
    (data) => (data.application = ' '),
    (data) => delete data.techniques[0].spot,
    (data) => (data.techniques[0].spot.image = 2),
    (data) => (data.techniques[0].spot = { image: 0, x: 20, y: 80 }),
  ]) {
    const data = response()
    edit(data)
    assert.throws(() => compileReport(data, { project, amount: 1 }), /缺少/)
  }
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
test('original-size bounds, radius, image count and deep-only measurements are enforced', () => {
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
  assert.match(brief(params), /未提供局部量测/)
})

test('export separates evidence, dimensions, measurements and optional project instructions', () => {
  const report = { ...params, inputs: ['海报'], measures: [frame], result: compileReport(response()) }
  const text = designText(item, report)
  assert.match(text, /原图可见[\s\S]*估算与判断[\s\S]*复用规则/)
  assert.match(text, /140 × 50 .*15 px .*30%/)
  assert.match(text, /未知 \| —/)
  assert.ok(text.endsWith(report.result.prompt + '\n'))
  assert.doesNotMatch(text, /项目提示词|吉他|指板/)
  const result = compileReport(response(), { project })
  const custom = designText(item, { ...report, project, result })
  const [generic, applied] = custom.split('## 通用设计语言提示词')[1].split('## 项目提示词')
  assert.equal(generic.trim(), report.result.prompt)
  assert.equal(applied.trim(), projectPrompt(result, project))
})

test('legacy reports remain readable and their prompts are identified as legacy', () => {
  const { language, application, boundaries, ...legacy } = sample
  legacy.prompt = '设计一个唱片应用'
  assert.ok(isReport(legacy))
  assert.equal(isReport({ ...legacy, boundaries }), false)
  assert.equal(projectPrompt(legacy, project), '')
  const text = designText(item, { ...params, inputs: ['海报'], result: legacy })
  assert.match(text, /旧版[\s\S]*设计一个唱片应用/)
  assert.doesNotMatch(text, /通用设计语言提示词/)
})

test('manual instructions distinguish reference roles and only request a project when supplied', () => {
  const general = manualBrief(params)
  assert.match(general, /通用设计语言提示词/)
  assert.match(general, /不要假定目标项目/)
  assert.doesNotMatch(general, /第三部分/)
  const custom = manualBrief({ ...params, project }, ['色彩', '排版'])
  assert.match(custom, /图 1 色彩 .*图 2 排版/)
  assert.ok(custom.endsWith(project))
  assert.doesNotMatch(custom.split('第三部分')[0], /吉他/)
})
