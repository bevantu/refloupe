import { test } from 'node:test'
import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, win32 } from 'node:path'
import { findCodex, runCodex, windowsCandidates } from '../bridge/codex.mjs'
import { processRequest } from '../bridge/host.mjs'

test('Windows locates standalone, desktop, PATH and npm executables in local directories', async (t) => {
  const env = {
    USERPROFILE: 'C:\\Users\\设计 师',
    LOCALAPPDATA: 'C:\\Users\\设计 师\\AppData\\Local',
    APPDATA: 'C:\\Users\\设计 师\\AppData\\Roaming',
    PATH: ';"D:\\有空格 & 工具";D:\\npm;.;relative;\\\\server\\share;Z:relative;\\rooted',
  }
  const desktop = win32.join(env.LOCALAPPDATA, 'OpenAI/Codex/bin')
  const older = 'aabb123456789012'
  const newer = 'abcd123456789012'
  t.mock.method(fs, 'readdir', async (dir) => {
    assert.equal(dir, desktop)
    return [older, newer, 'not-a-build'].map((name) => ({ name, isDirectory: () => true }))
  })
  t.mock.method(fs, 'stat', async (file) => ({
    isFile: () => file.startsWith(desktop) || file === 'D:\\npm\\codex.cmd',
    mtimeMs: file.includes(newer) ? 100 : 1,
  }))
  for (const [cpu, target] of [
    ['x64', 'x86_64'],
    ['arm64', 'aarch64'],
  ]) {
    const files = await windowsCandidates(env, cpu)
    assert.ok(files.every((f) => /^[CD]:\\.*\\codex\.exe$/i.test(f)))
    assert.ok(files.includes(win32.join(env.LOCALAPPDATA, 'Programs/OpenAI/Codex/bin/codex.exe')))
    assert.ok(files.includes(win32.join(env.USERPROFILE, '.codex/packages/standalone/current/bin/codex.exe')))
    assert.ok(files.includes('D:\\有空格 & 工具\\codex.exe'))
    assert.deepEqual(
      files.filter((f) => f.startsWith(desktop)),
      [
        win32.join(desktop, 'codex.exe'),
        win32.join(desktop, newer, 'codex.exe'),
        win32.join(desktop, older, 'codex.exe'),
      ],
    )
    for (const root of [win32.join(env.APPDATA, 'npm'), 'D:\\npm']) {
      const pkg = 'codex-win32-' + cpu
      const triple = target + '-pc-windows-msvc'
      const scope = win32.join(root, 'node_modules/@openai')
      assert.ok(
        files.includes(win32.join(scope, 'codex/node_modules/@openai', pkg, 'vendor', triple, 'bin/codex.exe')),
      )
      assert.ok(files.includes(win32.join(scope, pkg, 'vendor', triple, 'codex/codex.exe')))
    }
  }
})

test('Windows explicit executable overrides cannot fall back to a different CLI or a command shell', async () => {
  const good = 'C:\\工具 1\\codex.EXE'
  assert.deepEqual(await windowsCandidates({ REFLOUPE_CODEX: good, PATH: 'D:\\tools' }), [good])
  for (const path of [
    'codex.exe',
    'C:codex.exe',
    '\\\\server\\bin\\codex.exe',
    'C:\\tools\\codex.cmd',
    'C:\\tools\\codex.bat',
    'C:\\tools\\codex.ps1',
    'C:\\tools\\codex.exe" --other "more.exe',
  ]) {
    assert.deepEqual(await windowsCandidates({ REFLOUPE_CODEX: path, PATH: 'D:\\tools' }), [])
  }
})

test('Codex invocation accepts Chinese paths, isolates secrets and passes images, options and stdin intact', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), '助手 & %TEMP% (测试) '))
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 3 }))
  const runner = join(root, '模拟 Codex.cjs')
  const sample = await fs.readFile('public/samples/orbit.json', 'utf8')
  await fs.writeFile(join(root, 'report.json'), sample)
  await fs.writeFile(
    runner,
    `
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const args = process.argv.slice(2)
const opt = name => args[args.indexOf(name) + 1]
assert.equal(process.env.OPENAI_API_KEY, undefined)
assert.equal(process.env.REFLOUPE_CODEX, undefined)
assert.equal(fs.realpathSync(process.env.CODEX_HOME), fs.realpathSync(__dirname))
if (process.platform === 'win32') {
  assert.ok(process.env.USERPROFILE && process.env.LOCALAPPDATA && process.env.SystemRoot && process.env.TEMP)
}
if (args[0] === 'login') {
  assert.equal(args[1], 'status')
  console.error('Logged in using ChatGPT')
} else if (args[0] === 'exec' && args[1] === '--help') {
  console.log('--output-schema --no-subagents --ignore-user-config --ephemeral')
} else if (args[0] === 'app-server') {
  const lines = require('node:readline').createInterface({ input: process.stdin })
  lines.on('line', line => {
    const { id, method } = JSON.parse(line)
    if (!id) return
    const result = {
      initialize: {},
      'account/read': { account: { type: 'chatgpt', planType: 'pro' } },
      'model/list': { data: [{ id: 'vision', inputModalities: ['image'] }] },
    }[method]
    console.log(JSON.stringify({ id, result }))
  })
} else {
  assert.equal(args[0], 'exec')
  assert.equal(opt('--sandbox'), 'read-only')
  assert.equal(opt('--model'), 'vision')
  assert.ok(args.includes('approval_policy="never"'))
  assert.ok(args.includes('--ignore-user-config') && args.includes('--no-subagents') && args.includes('--ephemeral'))
  assert.ok(args.includes('shell_tool') && args.includes('unified_exec'))
  assert.ok(JSON.parse(fs.readFileSync(opt('--output-schema'))).properties.summary)
  assert.equal(fs.readFileSync(opt('--image')).toString('base64'), '/9j/')
  assert.equal(args.at(-1), '-')
  assert.ok(!args.join(' ').includes('中文项目'))
  let prompt = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', chunk => { prompt += chunk })
  process.stdin.on('end', () => {
    assert.ok(prompt.includes('中文项目 & %TEMP%'))
    fs.copyFileSync(path.join(__dirname, 'report.json'), opt('--output-last-message'))
  })
}
`,
  )
  const saved = { REFLOUPE_CODEX: process.execPath, OPENAI_API_KEY: 'dummy', CODEX_HOME: root }
  for (const [name, value] of Object.entries(saved)) {
    const old = process.env[name]
    t.after(() => {
      if (old === undefined) delete process.env[name]
      else process.env[name] = old
    })
    process.env[name] = value
  }
  const { spawn } = childProcess
  const calls = []
  t.mock.method(childProcess, 'spawn', (bin, args, options) => {
    assert.equal(bin, process.execPath)
    assert.equal(options.shell, false)
    assert.equal(options.windowsHide, true)
    calls.push(args[0])
    return spawn(bin, [runner, ...args], options)
  })
  const result = await processRequest({
    type: 'analyze',
    route: { provider: 'codex', model: 'vision', effort: 'default' },
    mode: 'quick',
    images: ['/9j/'],
    lens: '综合',
    note: '',
    project: '中文项目 & %TEMP%',
    palette: [],
  })
  assert.deepEqual(calls, ['login', 'exec', 'app-server', 'exec'])
  assert.equal(result.report.summary, JSON.parse(sample).summary)
  assert.equal(result.engine.model, 'vision')
})

test('Codex discovery and running analysis respect cancellation and timeout', async () => {
  const controller = new AbortController()
  const run = (timeout, signal) =>
    runCodex(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], tmpdir(), '', timeout, signal)
  const pending = run(5000, controller.signal)
  controller.abort()
  await assert.rejects(pending, /取消/)
  await assert.rejects(findCodex(tmpdir(), controller.signal), /取消/)
  await assert.rejects(run(50), /超时/)
})
