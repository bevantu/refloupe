import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { reportedModel, subscriptionCatalog } from '../bridge/subscription.mjs'

// Use a real native executable on Windows and POSIX, without a shell or shebang.
beforeEach((t) => {
  const { spawn } = childProcess
  t.mock.method(childProcess, 'spawn', (bin, args, options) =>
    spawn(bin, bin === process.execPath ? [join(options.cwd, 'test-codex.cjs'), ...args] : args, options),
  )
})

// This local stand-in has no access to any Codex process and makes no network calls.
async function fakeCLI(t, mode = 'normal') {
  const dir = await mkdtemp(join(tmpdir(), 'lens-catalog 空格 & '))
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const path = join(dir, 'test-codex.cjs')
  const runner = `
const assert=require('node:assert/strict')
const mode=${JSON.stringify(mode)}
assert.equal(process.argv[2],'app-server')
assert.equal(process.argv[3],'--stdio')
assert.ok(process.argv.includes('model_provider="openai"'))
assert.equal(process.env.OPENAI_API_KEY,undefined)
const cli=require('node:readline').createInterface({input:process.stdin})
let initialized=false
cli.on('line',line=>{
 const {id,method,params}=JSON.parse(line)
 const reply=result=>console.log(JSON.stringify({id,result}))
 if(mode==='hang')return
 if(mode==='broken')return console.log('private test contents')
 if(mode==='closed')return process.exit(1)
 if(mode==='oversize')return process.stdout.write('x'.repeat(2100000))
 if(method==='initialize') {
   assert.equal(id,1)
   reply({userAgent:'fake'})
 } else if(method==='initialized') {
   assert.equal(id,undefined)
   initialized=true
 } else if(method==='account/read') {
   assert.ok(initialized)
   assert.deepEqual(params,{refreshToken:false})
   console.log(JSON.stringify({method:'account/updated',params:{planType:'free'}}))
   reply({account:{type:mode==='apikey'?'apiKey':'chatgpt',email:'private@example.org',planType:mode==='novel'?'secret@example.org':'prolite'}})
 } else if(method==='model/list') {
   assert.equal(params.modelProvider,'openai')
   assert.equal(params.includeHidden,false)
   if(mode==='error') return console.log(JSON.stringify({id,error:{message:'private test contents'}}))
   if(mode==='empty') return reply({data:[]})
   if(params.cursor===undefined || mode==='cycle') return reply({data:[
     {model:'vision',displayName:'Vision A',supportedReasoningEfforts:['low','high','unknown','high','xhigh','ultra','persistent'].map(reasoningEffort=>({reasoningEffort})),isDefault:true,inputModalities:['text','image']},
     {model:'text',inputModalities:['text']},
     {model:'private',hidden:true},
     {model:'--disable'}, {model:'!'}, {model:'a b'}, {id:'private@example.org'}
   ],nextCursor:'page-2'})
   assert.equal(params.cursor,'page-2')
   reply({data:[{model:'vision'},{id:'legacy',displayName:'private@example.org'}],nextCursor:null})
 } else process.exit(1)
})
`
  await writeFile(path, runner)
  return (signal) => subscriptionCatalog(process.execPath, dir, signal)
}

test('subscription discovers image input and exact per-model reasoning choices, without account identifiers', async (t) => {
  const get = await fakeCLI(t)
  const result = await get()
  assert.deepEqual(result, {
    plan: 'Pro Lite',
    models: [
      {
        id: 'vision',
        label: 'Vision A',
        vision: true,
        efforts: ['low', 'high', 'xhigh', 'ultra', 'persistent'],
        recommended: true,
      },
      { id: 'text', label: 'text', vision: false, efforts: ['default'], recommended: false },
      { id: 'legacy', label: 'legacy', vision: true, efforts: ['default'], recommended: false },
    ],
  })
  const other = await fakeCLI(t, 'novel')
  assert.equal((await other()).plan, '未知套餐')
})

test('subscription refuses API-only logins and hides server errors, malformed replies, loops and empty catalogs', async (t) => {
  const get = await fakeCLI(t, 'apikey')
  await assert.rejects(get(), /ChatGPT 账号登录/)
  for (const mode of ['error', 'broken', 'empty', 'cycle', 'closed', 'oversize']) {
    const bad = await fakeCLI(t, mode)
    await assert.rejects(bad(), (e) => /无法获取/.test(e.message) && !e.message.includes('private'))
  }
  await assert.rejects(subscriptionCatalog(join(tmpdir(), 'lens-missing', 'codex.exe'), tmpdir()), /无法获取/)
})

test('subscription can be cancelled before and after launch', async (t) => {
  const get = await fakeCLI(t, 'hang')
  const controller = new AbortController()
  const pending = get(controller.signal)
  controller.abort()
  await assert.rejects(pending, /取消/)
  await assert.rejects(get(controller.signal), /取消/)
})

test('model label uses the CLI execution header only and never an echoed instruction', () => {
  const header =
    'OpenAI Codex v0.179.0-alpha.5.1\n--------\nworkdir: /tmp\nmodel: gpt-6.3-astra\nprovider: openai\n--------\n'
  assert.equal(reportedModel(header + 'user\nmodel: spoofed'), 'gpt-6.3-astra')
  assert.equal(reportedModel(('WARNING: startup\n' + header).replaceAll('\n', '\r\n')), 'gpt-6.3-astra')
  assert.equal(reportedModel(header.replace('model:', '\x1b[1mmodel:\x1b[0m')), 'gpt-6.3-astra')
  for (const text of [
    'user\n' + header,
    'model: spoofed',
    header.replace('gpt-6.3-astra', 'private@example.org'),
    header.replace('model:', 'model: second\nmodel:'),
    header.split('provider:')[0],
    undefined,
  ])
    assert.equal(reportedModel(text), undefined)
})
