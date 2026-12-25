import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, cp } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { EXTENSION_ID, HOST } from '../bridge/identity.mjs'
import { files } from '../bridge/install.mjs'
import { installWindows, windowsLauncher } from '../bridge/windows-install.mjs'

const node = 'C:\\中文 & 100%\\Node !\\node.exe'
const origin = 'chrome-extension://' + EXTENSION_ID + '/'
const source = resolve('bridge')
async function temp(t) {
  const root = await mkdtemp(join(tmpdir(), 'Refloupe 设计 & 测试 '))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }))
  return root
}

test('Windows launcher quotes the Node executable, uses its own directory and forwards only the origin', () => {
  const launch = windowsLauncher(node)
  assert.ok(launch.includes('"C:\\中文 & 100%%\\Node !\\node.exe" "%~dp0host.mjs" "%~1"'))
  assert.ok(launch.startsWith('@echo off\r\nsetlocal DisableDelayedExpansion\r\n'))
  assert.doesNotMatch(launch, /%\*|(?<!\r)\n/)
  for (const path of ['node.exe', 'C:\\bad"file', 'C:\\two\nlines']) assert.throws(() => windowsLauncher(path))
})

test('Windows setup checks the installed bridge, registers only the allowed extension and preserves user data', async (t) => {
  const root = await temp(t)
  const dir = join(root, 'Refloupe', 'bridge')
  const path = join(dir, HOST + '.json')
  const credentials = join(root, 'Refloupe', 'credentials')
  await mkdir(credentials, { recursive: true })
  await writeFile(join(credentials, 'key'), 'sealed')
  const settings = []
  let verified = 0
  const options = {
    root,
    node,
    source,
    files,
    registry: (entry) => settings.push(entry),
    verify: (launcher) => {
      assert.equal(launcher, join(dir, 'run.cmd'))
      const message = Buffer.from('{"type":"status"}')
      const header = Buffer.alloc(4)
      header.writeUInt32LE(message.length)
      const input = Buffer.concat([header, message])
      const invoke = (caller) =>
        spawnSync(process.execPath, [join(dirname(launcher), 'host.mjs'), caller, '--parent-window=0'], {
          input,
          timeout: 5000,
        })
      const accepted = invoke(origin)
      assert.equal(accepted.status, 0, accepted.stderr?.toString())
      assert.equal(accepted.stdout.readUInt32LE(), accepted.stdout.length - 4)
      assert.deepEqual(JSON.parse(accepted.stdout.subarray(4)), {
        ok: true,
        languageVersion: 3,
        settingsVersion: 1,
      })
      const rejected = invoke('chrome-extension://different/')
      assert.equal(rejected.status, 1)
      assert.equal(rejected.stdout.length, 0)
      verified++
    },
  }
  const targets = await installWindows(options)
  assert.deepEqual(targets, ['Chrome', 'Edge', 'Chromium', 'Brave', 'Vivaldi'])
  assert.equal(settings[0].path, path)
  assert.equal(settings[0].remove, false)
  assert.ok(settings[0].keys.includes('Software\\Google\\Chrome\\NativeMessagingHosts\\' + HOST))
  assert.ok(settings[0].keys.includes('Software\\Microsoft\\Edge\\NativeMessagingHosts\\' + HOST))
  const manifest = JSON.parse(await readFile(path, 'utf8'))
  assert.deepEqual(manifest.allowed_origins, [origin])
  assert.equal(manifest.name, HOST)
  assert.equal(manifest.type, 'stdio')
  assert.equal(manifest.path, join(dir, 'run.cmd'))
  assert.equal(await readFile(manifest.path, 'utf8'), windowsLauncher(node))
  await installWindows(options)
  assert.equal(verified, 2)
  await writeFile(join(dir, 'other.txt'), 'keep')
  for (let i = 0; i < 2; i++) await installWindows({ ...options, remove: true })
  assert.deepEqual(settings[3], { ...settings[0], remove: true })
  assert.deepEqual(await readdir(dir), ['other.txt'])
  assert.equal(await readFile(join(credentials, 'key'), 'utf8'), 'sealed')
})

test('Failed Windows installs restore the old files and do not overwrite another installation', async (t) => {
  const root = await temp(t)
  const dir = join(root, 'Refloupe', 'bridge')
  const options = { source, files, root, node, registry: () => {}, verify: () => {} }
  await assert.rejects(
    installWindows({
      ...options,
      verify: () => {
        throw Error('startup')
      },
    }),
    /startup/,
  )
  assert.deepEqual(await readdir(dir), [])
  await installWindows(options)
  await assert.rejects(
    installWindows({
      ...options,
      node: 'D:\\New\\node.exe',
      registry: () => {
        throw Error('conflict')
      },
    }),
    /conflict/,
  )
  assert.equal(await readFile(join(dir, 'run.cmd'), 'utf8'), windowsLauncher(node))
  const file = join(dir, HOST + '.json')
  await writeFile(file, JSON.stringify({ path: 'other' }))
  for (const remove of [true, false]) await assert.rejects(installWindows({ ...options, remove }), /保留/)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { path: 'other' })
  await assert.rejects(installWindows({ ...options, host: '..\\..\\wrong' }), /无效/)
  await assert.rejects(installWindows({ ...options, root: 'relative' }), /目录/)
})

test(
  'Windows double-click scripts install, re-install and remove an isolated host',
  { skip: process.platform !== 'win32' },
  async (t) => {
    const root = await temp(t)
    const bridge = join(root, '助手 文件')
    await cp(source, bridge, { recursive: true })
    const host = 'studio.refloupe.test_' + randomUUID().replaceAll('-', '')
    const identity = join(bridge, 'identity.mjs')
    await writeFile(identity, (await readFile(identity, 'utf8')).replace(HOST, host))
    const env = { ...process.env, LOCALAPPDATA: root }
    const invoke = (action) => {
      const launcher = join(bridge, action + '分析助手.cmd')
      const result = spawnSync(
        join(process.env.SystemRoot, 'System32', 'cmd.exe'),
        ['/d', '/s', '/c', '""%RUN_SCRIPT%""'],
        {
          env: { ...env, RUN_SCRIPT: launcher },
          windowsVerbatimArguments: true,
          input: '\r\n',
          timeout: 60000,
        },
      )
      assert.equal(result.status, 0, result.stdout?.toString() + result.stderr?.toString())
    }
    const query = () =>
      spawnSync(join(process.env.SystemRoot, 'System32', 'reg.exe'), [
        'query',
        'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\' + host,
        '/ve',
      ]).status
    assert.notEqual(query(), 0)
    try {
      invoke('安装')
      assert.equal(query(), 0)
      invoke('安装')
      assert.equal(query(), 0)
    } finally {
      invoke('移除')
    }
    assert.notEqual(query(), 0)
    invoke('移除')
  },
)

test('An interrupted upgrade or removal leaves enough information to retry', async (t) => {
  const root = await temp(t)
  const dir = join(root, 'Refloupe', 'bridge')
  const options = { source, files, root, node, registry: () => {}, verify: () => {} }
  await installWindows(options)
  const blocker = join(dir, files[1])
  await writeFile(join(dir, files[0]), 'previous')
  await rm(blocker)
  await mkdir(blocker)
  await assert.rejects(installWindows(options))
  assert.equal(await readFile(join(dir, files[0]), 'utf8'), 'previous')
  await assert.rejects(installWindows({ ...options, remove: true }))
  assert.equal(JSON.parse(await readFile(join(dir, HOST + '.json'), 'utf8')).name, HOST)
  await rm(blocker, { recursive: true })
  await installWindows({ ...options, remove: true })
  await installWindows(options)
  assert.deepEqual(await readFile(join(dir, files[0])), await readFile(join(source, files[0])))
})
