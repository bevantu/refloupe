import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  choiceOf,
  verifySelection,
  catalogOf,
  connection,
  engineOf,
  describeEngine,
} from '../bridge/models.mjs'
import { validate } from '../bridge/host.mjs'
const summary = { provider: 'codex', plan: 'Pro Lite' }
const quick = { id: 'gpt-6-luna', vision: true, efforts: ['low', 'medium', 'high'] }
const deep = { id: 'gpt-6.3-astra', vision: true, recommended: true, efforts: ['low', 'high', 'xhigh'] }
const cat = catalogOf(summary, {
  ...summary,
  models: [deep, quick, { id: 'text-only', vision: false }, { id: 'new' }, deep],
})
test('Default subscription choices use available models with independent efforts', () => {
  assert.equal(cat.models.length, 4)
  assert.deepEqual(choiceOf(cat, 'quick'), { provider: 'codex', model: quick.id, effort: 'low' })
  assert.deepEqual(choiceOf(cat, 'deep'), { provider: 'codex', model: deep.id, effort: 'high' })
  assert.equal(choiceOf(cat, 'quick', deep.id, 'medium').effort, 'low')
  assert.equal(choiceOf(cat, 'deep', quick.id, 'medium').effort, 'medium')
  assert.equal(choiceOf(cat, 'quick', 'text-only'), undefined)
  assert.equal(choiceOf(cat, 'quick', 'nonexistent'), undefined)
  assert.equal(
    choiceOf(catalogOf(summary, { models: [{ id: 'other', vision: true, efforts: ['medium'] }] }), 'deep')
      .effort,
    'medium',
  )
})
test('Do not switch providers, accept text only, silently replace removed models or guess vision', () => {
  const choice = choiceOf(cat, 'quick')
  for (const patch of [
    { provider: 'gemini' },
    { model: 'new' },
    { model: 'text-only', confirmVision: true },
    { model: 'retired' },
    { effort: 'xhigh' },
  ])
    assert.throws(() => verifySelection(cat, { ...choice, ...patch }))
  const confirmed = { ...choice, effort: 'default', model: 'new', confirmVision: true }
  assert.deepEqual(verifySelection(cat, confirmed), confirmed)
  const input = { ...choice, actualModel: 'gpt-new', key: 'private', baseUrl: 'https://example.org/api' }
  assert.deepEqual(engineOf(input), { ...choice, actualModel: 'gpt-new' })
  assert.match(describeEngine(input), /gpt-new.*gpt-6-luna/)
})
test('Only local servers can opt out of authentication. Named providers have fixed destinations', () => {
  for (const s of [
    { provider: 'codex', baseUrl: 'https://example.org' },
    { provider: 'custom', baseUrl: 'https://example.org', anonymous: true },
    { provider: 'custom', baseUrl: 'http://localhost.example.org/v1' },
    { provider: 'custom', baseUrl: 'https://test:pass@example.org' },
    { provider: 'custom', baseUrl: 'https://example.org?secret=private' },
    { provider: 'openai', manual: 'my-model' },
    { provider: 'custom', baseUrl: 'https://example.org', manual: '../path' },
    { provider: '__proto__' },
  ])
    assert.throws(() => connection(s))
  const local = { provider: 'custom', baseUrl: 'http://127.0.0.1:8080/v1', anonymous: true }
  assert.deepEqual(connection({ ...local, baseUrl: local.baseUrl + '/', key: 'must-be-dropped' }), local)
  for (const route of [local, { provider: 'codex' }])
    assert.throws(() => validate({ type: 'connect', route, key: 'unused-key' }))
  const c = catalogOf(local, { models: [{ id: 'a', vision: true, efforts: ['default', 'low', 'high'] }] })
  assert.equal(choiceOf(c, 'quick').effort, 'default')
})
