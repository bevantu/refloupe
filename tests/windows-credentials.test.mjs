import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import fs, { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { loadKey, removeKey, saveKey } from '../bridge/credentials.mjs'

const windows = process.platform === 'win32'
const base = 'https://catalog.example:8443/team/v1'
const token = () => randomBytes(32).toString('base64url')

// All file operations, even for the real Windows round trip, are isolated.
async function isolate(t) {
  const root = await mkdtemp(join(tmpdir(), 'Refloupe 密钥 '))
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')
  const { LOCALAPPDATA, SystemRoot } = process.env
  t.after(async () => {
    Object.defineProperty(process, 'platform', platform)
    for (const [name, value] of Object.entries({ LOCALAPPDATA, SystemRoot })) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    await rm(root, { recursive: true, force: true })
  })
  process.env.LOCALAPPDATA = root
  if (!windows) {
    Object.defineProperty(process, 'platform', { value: 'win32' })
    process.env.SystemRoot = join(root, 'Windows')
  }
  return join(root, 'Refloupe', 'credentials')
}

// Replace only PowerShell. Opaque random handles stand in for ciphertext,
// with the original payload and its binding kept in memory for the test.
function fakePowerShell(t) {
  const store = new Map()
  const log = []
  const state = { log, failure: '' }
  t.mock.method(childProcess, 'spawn', (bin, args, opts) => {
    log.push([bin, args, opts])
    const child = new EventEmitter()
    child.stdin = new PassThrough()
    child.stdout = new PassThrough()
    let input = ''
    child.stdin.on('data', (chunk) => (input += chunk))
    child.stdin.on('end', () => {
      assert.equal(bin, join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'))
      assert.deepEqual(args.slice(0, -1), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command'])
      assert.equal(opts.windowsHide, true)
      assert.equal(opts.shell, false)
      assert.deepEqual(opts.stdio, ['pipe', 'pipe', 'ignore'])
      const script = args.at(-1)
      assert.match(script, /DataProtectionScope\]::CurrentUser/)
      const [binding, encoded] = input.trimEnd().split('\n')
      assert.equal(Buffer.from(binding, 'base64').length, 32)
      if (state.failure === 'missing') {
        child.emit('error', Object.assign(Error(input), { code: 'ENOENT' }))
        return
      }
      if (state.failure === 'exit') {
        child.stdout.write(input)
        child.emit('close', 1)
        return
      }
      if (script.includes('::Protect(')) {
        const sealed = randomBytes(64)
        store.set(sealed.toString('base64'), { binding, data: Buffer.from(encoded, 'base64') })
        child.stdout.write(sealed)
      } else {
        assert.match(script, /::Unprotect\(/)
        const saved = store.get(encoded)
        if (saved?.binding !== binding) return child.emit('close', 1)
        child.stdout.write(saved.data)
      }
      child.emit('close', 0)
    })
    return child
  })
  return state
}

async function roundTrip(dir) {
  const first = token() + '!"$()*+,;=\\'
  const next = token().repeat(42).slice(0, 1800)
  assert.equal(await loadKey('openai'), '')
  await saveKey('openai', '', first)
  assert.ok((await loadKey('openai')) === first)
  const [file] = await readdir(dir)
  assert.match(file, /^[0-9a-f]{64}\.dpapi$/)
  const sealed = await readFile(join(dir, file))
  assert.ok(!sealed.includes(first) && !sealed.includes(Buffer.from(first).toString('base64')))
  await saveKey('openai', '', next)
  assert.ok((await loadKey('openai')) === next)
  await saveKey('custom', base, first)
  assert.ok((await loadKey('custom', 'https://CATALOG.EXAMPLE:8443/team/v1/')) === first)
  for (const other of [
    base + '/other',
    base.replace('team', 'Team'),
    base.replace(':8443', ''),
    base.replace('catalog.', 'other.'),
  ]) {
    assert.equal(await loadKey('custom', other), '')
    await removeKey('custom', other)
  }
  const custom = (await readdir(dir)).find((name) => name !== file)
  assert.match(custom, /^[0-9a-f]{64}\.dpapi$/)
  await copyFile(join(dir, file), join(dir, custom))
  await assert.rejects(loadKey('custom', base), /Windows/)
  await removeKey('custom', base)
  await removeKey('openai')
  await removeKey('openai')
  assert.equal(await loadKey('openai'), '')
  assert.deepEqual(await readdir(dir), [])
  return [first, next]
}

test('Windows stores only sealed data and keeps keys and service addresses off the command line', async (t) => {
  const dir = await isolate(t)
  const { log } = fakePowerShell(t)
  const secrets = await roundTrip(dir)
  const commands = JSON.stringify(log)
  for (const value of [...secrets, 'catalog.example']) {
    assert.ok(!commands.includes(value))
    assert.ok(!commands.includes(Buffer.from(value).toString('base64')))
  }
})

test('Windows preserves the last complete key when a save fails or multiple hosts write at once', async (t) => {
  const dir = await isolate(t)
  const state = fakePowerShell(t)
  const keys = Array.from({ length: 8 }, token)
  for (let round = 0; round < 5; round++) {
    await Promise.all(keys.map((key) => saveKey('gemini', '', key)))
    assert.ok(keys.includes(await loadKey('gemini')))
  }
  const saved = await loadKey('gemini')
  assert.ok(keys.includes(saved))
  const [file] = await readdir(dir)
  assert.deepEqual(await readdir(dir), [file])
  const next = token()
  for (const problem of ['exit', 'missing']) {
    state.failure = problem
    const safe = (e) =>
      /Windows/.test(e.message) &&
      ![saved, next, dir].some(
        (s) => e.message.includes(s) || e.message.includes(Buffer.from(s).toString('base64')),
      )
    await assert.rejects(saveKey('gemini', '', next), safe)
    await assert.rejects(loadKey('gemini'), safe)
  }
  state.failure = ''
  assert.ok((await loadKey('gemini')) === saved)
  const path = join(dir, file)
  const calls = state.log.length
  for (const size of [0, 16385]) {
    await writeFile(path, Buffer.alloc(size))
    await assert.rejects(loadKey('gemini'), /Windows/)
  }
  assert.equal(state.log.length, calls)
  await removeKey('gemini')
  await mkdir(path)
  await assert.rejects(saveKey('gemini', '', next), /Windows/)
  assert.deepEqual(await readdir(dir), [file])
  await assert.rejects(removeKey('gemini'), /Windows/)
})

test('Windows retries a locked destination and keeps the previous key if it stays locked', async (t) => {
  const dir = await isolate(t)
  fakePowerShell(t)
  await saveKey('openai', '', token())
  const [file] = await readdir(dir)
  const original = fs.rename
  const locks = ['EPERM', 'EBUSY', 'EACCES']
  let attempts = 0
  t.mock.method(fs, 'rename', async (from, to) => {
    attempts++
    if (locks.length) throw Object.assign(Error(), { code: locks.shift() })
    return original(from, to)
  })
  const key = token()
  await saveKey('openai', '', key)
  assert.equal(attempts, 4)
  assert.ok((await loadKey('openai')) === key)
  locks.push(...Array(10).fill('EPERM'))
  await assert.rejects(saveKey('openai', '', token()), /Windows/)
  assert.ok((await loadKey('openai')) === key)
  assert.deepEqual(await readdir(dir), [file])
})

test('Real Windows DPAPI round trip in a disposable folder', { skip: !windows }, async (t) => {
  await roundTrip(await isolate(t))
})
