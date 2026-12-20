import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { apiCatalog, apiAnalyze, customModel } from '../bridge/api.mjs'
import { schema, compileReport } from '../bridge/contract.mjs'
import { catalogOf, verifySelection } from '../bridge/models.mjs'

const key = 'fixture-credential'
const images = ['/9j/AAAA', '/9j/AAAB']
const prompt = '按图提取通用设计语言'
const sample = JSON.parse(await readFile(new URL('../public/samples/orbit.json', import.meta.url)))
const report = Object.fromEntries(schema.required.map((k) => [k, k === 'sourceTerms' ? ['唱片'] : sample[k]]))
const content = JSON.stringify(report)
function standIn(provider, ...results) {
  const calls = []
  const fetcher = async (url, { method, headers, body, redirect, signal }) => {
    calls.push({ url, method, headers, body: body ? JSON.parse(body) : undefined, redirect, signal })
    const result = results.shift()
    return result instanceof Response ? result : Response.json(result)
  }
  return { provider, key, images, prompt, schema, fetcher, calls }
}
const completion = { choices: [{ message: { content, reasoning_content: 'ignored' }, finish_reason: 'stop' }] }

test('OpenAI lists models without images and sends schema, model, images and effort via Responses', async () => {
  const opts = standIn(
    'openai',
    {
      data: [
        { id: 'gpt-6.3-astra' },
        { id: 'gpt-6-luna' },
        { id: 'text-embedding-3-small' },
        { id: 'gpt-4.1-mini' },
        { id: 'gpt-5.4-mini-2026-03-17' },
      ],
    },
    {
      model: 'gpt-6.3-astra-2026-12-01',
      status: 'completed',
      output: [
        { type: 'reasoning', content: [{ type: 'reasoning_text', text: 'ignore' }] },
        { type: 'message', content: [{ type: 'output_text', text: content }] },
      ],
    },
  )
  const models = await apiCatalog(opts)
  assert.deepEqual(
    models.map((m) => m.vision),
    [true, true, false, true, true],
  )
  assert.deepEqual(models[0].efforts, ['low', 'medium', 'high', 'xhigh', 'max'])
  assert.ok(models[1].efforts.includes('none'))
  assert.deepEqual(models[3].efforts, ['default'])
  assert.ok(models[4].efforts.includes('xhigh'))
  const ret = await apiAnalyze({ ...opts, model: models[0].id, effort: 'max' })
  assert.equal(ret.actualModel, 'gpt-6.3-astra-2026-12-01')
  assert.equal(compileReport(ret.raw).prompt, sample.prompt)
  const [get, post] = opts.calls
  assert.equal(get.url, 'https://api.openai.com/v1/models')
  assert.equal(get.method, 'GET')
  assert.equal(get.body, undefined)
  assert.equal(post.url, 'https://api.openai.com/v1/responses')
  assert.equal(post.method, 'POST')
  assert.equal(post.headers.authorization, 'Bearer ' + key)
  assert.equal(post.redirect, 'error')
  assert.equal(post.body.store, false)
  assert.equal(post.body.model, 'gpt-6.3-astra')
  assert.equal(post.body.reasoning.effort, 'max')
  assert.deepEqual(post.body.text.format.schema, schema)
  assert.equal(post.body.text.format.strict, true)
  assert.equal(post.body.input[0].content[0].text, prompt)
  assert.deepEqual(
    post.body.input[0].content.slice(1).map((x) => x.image_url),
    images.map((x) => 'data:image/jpeg;base64,' + x),
  )
  assert.ok(!JSON.stringify(post.body).includes(key))
})

test('Gemini keeps the key out of URLs, follows catalog pagination, sends images and skips thought summaries', async () => {
  const response = {
    modelVersion: 'gemini-3.8-flash-001',
    candidates: [
      { finishReason: 'STOP', content: { parts: [{ thought: true, text: 'ignored' }, { text: content }] } },
    ],
  }
  const opts = standIn(
    'gemini',
    {
      models: [
        { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-embedding-001' },
      ],
      nextPageToken: 'A&B?',
    },
    {
      models: [
        { name: 'models/gemini-2.5-pro' },
        { name: 'models/gemini-4-neon' },
        { name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['countTokens'] },
      ],
    },
    response,
    response,
  )
  const models = await apiCatalog(opts)
  assert.deepEqual(
    models.map((m) => m.vision),
    [true, false, true, true, false],
  )
  assert.equal(models[0].id, 'gemini-3.8-flash')
  assert.deepEqual(models[0].efforts, ['low', 'medium', 'high'])
  assert.ok(models[3].efforts.includes('xhigh'))
  assert.ok(!models[2].efforts.includes('none'))
  const ret = await apiAnalyze({ ...opts, model: models[0].id, effort: 'medium' })
  assert.equal(ret.actualModel, response.modelVersion)
  assert.deepEqual(ret.raw, report)
  await apiAnalyze({ ...opts, model: models[2].id, effort: 'high' })
  const [g1, g2, p1, p2] = opts.calls
  assert.equal(g1.headers['x-goog-api-key'], key)
  assert.equal(g2.headers.authorization, undefined)
  assert.equal(new URL(g2.url).searchParams.get('pageToken'), 'A&B?')
  assert.equal(
    p1.url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
  )
  assert.ok(opts.calls.every((c) => !c.url.includes(key)))
  assert.deepEqual(p1.body.generationConfig.thinkingConfig, { thinkingLevel: 'MEDIUM' })
  assert.deepEqual(p2.body.generationConfig.thinkingConfig, { thinkingBudget: 8192 })
  assert.deepEqual(p1.body.generationConfig.responseJsonSchema, schema)
  assert.deepEqual(
    p1.body.contents[0].parts.slice(1).map((p) => p.inlineData),
    images.map((data) => ({ mimeType: 'image/jpeg', data })),
  )
})

test('DeepSeek respects catalog modalities and advertised levels, and can turn off thinking', async () => {
  const opts = standIn(
    'deepseek',
    {
      data: [
        {
          id: 'deepseek-flash',
          input_modalities: ['image', 'text'],
          effort: { supported_levels: ['low', 'max'] },
        },
        { id: 'deepseek-v4-pro', input_modalities: ['text'] },
        { id: 'deepseek-v4-flash-vision-exp' },
        { id: 'deepseek-chat' },
      ],
    },
    completion,
    completion,
  )
  const models = await apiCatalog(opts)
  assert.deepEqual(
    models.map((m) => m.vision),
    [true, false, true, false],
  )
  assert.deepEqual(models[0].efforts, ['none', 'low', 'max'])
  const catalog = catalogOf(opts, { models })
  const choice = { provider: opts.provider, model: models[0].id, effort: 'max' }
  assert.throws(
    () => verifySelection(catalog, { ...choice, model: 'deepseek-v4-pro', confirmVision: true }),
    /支持图片/,
  )
  assert.throws(() => verifySelection(catalog, { ...choice, effort: 'medium' }), /思考强度/)
  const ret = await apiAnalyze({ ...opts, ...verifySelection(catalog, choice) })
  assert.deepEqual(ret, { raw: report })
  await apiAnalyze({ ...opts, ...choice, effort: 'none' })
  const [, on, off] = opts.calls
  assert.equal(on.url, 'https://api.deepseek.com/chat/completions')
  assert.equal(on.body.model, 'deepseek-flash')
  assert.deepEqual(on.body.thinking, { type: 'enabled' })
  assert.equal(on.body.reasoning_effort, 'max')
  assert.deepEqual(on.body.response_format, { type: 'json_object' })
  assert.ok(on.body.messages[0].content[0].text.includes(JSON.stringify(schema)))
  assert.deepEqual(
    on.body.messages[0].content.slice(1).map((c) => c.image_url.url),
    images.map((x) => 'data:image/jpeg;base64,' + x),
  )
  assert.deepEqual(off.body.thinking, { type: 'disabled' })
  assert.equal(off.body.reasoning_effort, undefined)
})

test('custom APIs require explicit confirmation when model capabilities are missing and respect local anonymous mode', async () => {
  const id = 'vendor/demo:24b'
  const opts = {
    ...standIn(
      'custom',
      {
        data: [
          { id },
          { id: 'text', architecture: { input_modalities: ['text'] } },
          { id: 'image', architecture: { input_modalities: ['text', 'image'] } },
        ],
      },
      completion,
      completion,
    ),
    baseUrl: 'http://127.0.0.1:8891/v1/',
    anonymous: true,
    key: '',
  }
  const models = await apiCatalog(opts)
  assert.deepEqual(
    models.map((m) => m.vision),
    [null, false, true],
  )
  assert.deepEqual(customModel(id), models[0])
  assert.throws(() => customModel('../wrong'))
  const catalog = catalogOf(opts, { models })
  const pick = { provider: 'custom', model: id, effort: 'default' }
  assert.throws(() => verifySelection(catalog, pick), /确认/)
  const selection = verifySelection(catalog, { ...pick, confirmVision: true })
  const ret = await apiAnalyze({ ...opts, ...selection })
  assert.deepEqual(ret.raw, report)
  await apiAnalyze({ ...opts, ...selection, effort: 'medium' })
  const [get, def, custom] = opts.calls
  assert.equal(get.url, 'http://127.0.0.1:8891/v1/models')
  assert.equal(def.url, 'http://127.0.0.1:8891/v1/chat/completions')
  assert.equal(def.headers.authorization, undefined)
  assert.equal(def.body.reasoning_effort, undefined)
  assert.equal(custom.body.reasoning_effort, 'medium')
  assert.equal(custom.body.model, id)
})

test('requests stop on unsafe destinations, missing credentials or invalid models, without a second provider', async () => {
  const opts = standIn('openai')
  const custom = { ...opts, provider: 'custom' }
  for (const baseUrl of [
    'file:///tmp/v1',
    'https://example.com?api_key=hidden',
    'https://secret@example.com/v1',
    'http://example.com/v1',
  ]) {
    await assert.rejects(apiCatalog({ ...custom, baseUrl }))
  }
  await assert.rejects(apiCatalog({ ...opts, baseUrl: 'https://example.org/v1' }))
  await assert.rejects(apiCatalog({ ...custom, baseUrl: 'https://example.org/v1', anonymous: true, key: '' }))
  await assert.rejects(apiCatalog({ ...opts, key: '' }))
  await assert.rejects(apiCatalog({ ...opts, key: 'secret\nheader' }))
  await assert.rejects(apiAnalyze({ ...opts, provider: 'gemini', model: 'other/path' }))
  await assert.rejects(apiAnalyze({ ...opts, model: 'any', effort: 'invalid' }))
  await assert.rejects(apiCatalog({ ...opts, signal: AbortSignal.abort() }), /停止/)
  assert.equal(opts.calls.length, 0)
})

test('provider diagnostics, invalid JSON, redirects, and echoed credentials never appear in reports or errors', async () => {
  const opts = standIn(
    'openai',
    new Response(key, { status: 401 }),
    new Response(key, { status: 307, headers: { location: 'https://example.org' } }),
    new Response('{oops'),
    { data: [{ id: key }] },
    { status: 'incomplete' },
    { output: [{ type: 'message', content: [{ type: 'output_text', text: '{invalid' }] }] },
  )
  const cleanError = (err) => !err.message.includes(key) && /[\u4e00-\u9fff]/.test(err.message)
  for (let i = 0; i < 4; i++) await assert.rejects(apiCatalog(opts), cleanError)
  for (let i = 0; i < 2; i++) await assert.rejects(apiAnalyze({ ...opts, model: 'gpt-6-luna' }), cleanError)
  assert.equal(opts.calls.length, 6)
  assert.ok(opts.calls.every((x) => x.redirect === 'error'))
  await assert.rejects(
    apiCatalog({
      ...opts,
      fetcher: async () => {
        throw Error(key)
      },
    }),
    cleanError,
  )
})
