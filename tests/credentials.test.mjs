import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { processRequest } from '../bridge/host.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { PassThrough } from 'node:stream'
import { HOST } from '../bridge/identity.mjs'
import { loadKey, removeKey, saveKey, validApiKey } from '../bridge/credentials.mjs'

const service = HOST + '.api'
const base = 'https://catalog.example:8443/team/v1'
const token = () => randomBytes(32).toString('base64url')
const keychainTest = (name, fn) => test(name, { skip: process.platform === 'win32' }, fn)

// Simulate the security tool in memory. No real account or login keychain
// is ever used. Check the arguments separately from the data on stdin.
function fakeKeychain(t, errorCode) {
  const store = new Map()
  const log = []
  t.mock.method(childProcess, 'spawn', (bin, args, opts) => {
    const child = new EventEmitter()
    child.stdin = new PassThrough()
    child.stdout = new PassThrough()
    let data = ''
    child.stdin.on('data', (chunk) => (data += chunk))
    child.stdin.on('end', () => {
      assert.equal(bin, '/usr/bin/security')
      assert.equal(opts.shell, false)
      assert.equal(opts.stdio[2], 'ignore')
      log.push(args)
      if (errorCode) {
        child.stdout.write(data)
        child.emit('close', errorCode)
        return
      }
      if (args[0] === '-i') {
        assert.deepEqual(args, ['-i'])
        assert.equal(opts.stdio[1], 'ignore')
        assert.ok(data.length < 4096)
        const [, , , scope, , id, , hex] = data.trimEnd().split(' ')
        assert.equal(scope, service)
        assert.match(id, /^(openai|gemini|deepseek|custom-[a-f0-9]{64})$/)
        assert.ok(/^[0-9a-f]+$/.test(hex))
        assert.ok(data === `add-generic-password -U -s ${service} -a ${id} -X ${hex}\n`)
        store.set(id, Buffer.from(hex, 'hex').toString('utf8'))
      } else {
        const [op, , , , id] = args
        const read = op === 'find-generic-password'
        if (!read) assert.equal(op, 'delete-generic-password')
        assert.deepEqual(args, [op, '-s', service, '-a', id, ...(read ? ['-w'] : [])])
        assert.equal(data, '')
        if (!store.has(id)) return child.emit('close', 44)
        if (read) child.stdout.write(store.get(id) + '\n')
        else store.delete(id)
      }
      child.emit('close', 0)
    })
    return child
  })
  return { log, store }
}

keychainTest('Keychain saves, replaces and deletes scoped entries without keys in argv', async (t) => {
  const { log } = fakeKeychain(t)
  const first = token() + '!"$()*+,;=\\'
  const max = 'x'.repeat(1800)
  assert.equal(await loadKey('openai'), '')
  await saveKey('openai', '', first)
  await saveKey('gemini', '', max)
  assert.ok((await loadKey('openai')) === first)
  assert.ok((await loadKey('gemini')) === max)
  await saveKey('openai', '', max)
  assert.ok((await loadKey('openai')) === max)
  await removeKey('openai')
  await removeKey('openai')
  assert.equal(await loadKey('openai'), '')
  assert.ok((await loadKey('gemini')) === max)
  for (const secret of [first, max]) {
    assert.ok(!JSON.stringify(log).includes(secret))
    assert.ok(!JSON.stringify(log).includes(Buffer.from(secret).toString('hex')))
  }
})

keychainTest('Custom keys stay bound to scheme, host, port and case-sensitive path', async (t) => {
  const { log } = fakeKeychain(t)
  const key = token()
  await saveKey('custom', base, key)
  assert.ok((await loadKey('custom', 'https://CATALOG.EXAMPLE:8443/team/v1/')) === key)
  for (const other of [
    base + '/other',
    base.replace('team', 'Team'),
    base.replace(':8443', ''),
    base.replace('catalog.', 'foo.'),
  ]) {
    assert.equal(await loadKey('custom', other), '')
    await removeKey('custom', other)
  }
  await saveKey('custom', 'http://127.0.0.1:8011/v1', token())
  assert.equal(await loadKey('custom', 'https://127.0.0.1:8011/v1'), '')
  assert.ok((await loadKey('custom', base)) === key)
  assert.equal(await loadKey('deepseek'), '')
  assert.ok(!JSON.stringify(log).includes('catalog.example'))
})

test('Invalid keys, service names and destinations are rejected before spawning', async (t) => {
  const { log } = fakeKeychain(t)
  for (const key of [null, 42, [], '', ' x', 'a\0b', 'a\nother', 'x\r', 'x\t', 'x'.repeat(1801)]) {
    assert.ok(!validApiKey(key))
    await assert.rejects(saveKey('deepseek', '', key), /密钥/)
  }
  for (const address of [
    '',
    'x',
    'https://a\nb',
    'http://public.example',
    'https://user:k@a',
    base + '?key',
    base + '#part',
    base + '\\foo',
  ]) {
    await assert.rejects(loadKey('custom', address), /地址/)
  }
  await assert.rejects(loadKey('openai', base), /服务商/)
  await assert.rejects(removeKey('deepseek\nother'), /服务商/)
  assert.equal(log.length, 0)
})

keychainTest('Keychain failures are distinct from missing keys and contain no underlying output', async (t) => {
  const key = token()
  fakeKeychain(t, 1)
  const safe = (err) =>
    /钥匙串/.test(err.message) &&
    !err.message.includes(key) &&
    !err.message.includes(Buffer.from(key).toString('hex'))
  await assert.rejects(saveKey('openai', '', key), safe)
  await assert.rejects(loadKey('gemini'), safe)
  await assert.rejects(removeKey('deepseek'), safe)
})

test(
  'Real macOS security round trip in a disposable private keychain',
  {
    skip: process.platform !== 'darwin' || process.env.REFLOUPE_TEST_KEYCHAIN !== '1',
  },
  async (t) => {
    const dir = await mkdtemp('/private/tmp/refloupe-test-')
    const file = dir + '/isolated.keychain'
    t.after(() => rm(dir, { recursive: true, force: true }))
    const setup = childProcess.spawnSync('/usr/bin/security', ['-i'], {
      input: `create-keychain -p ${token()} ${file}\n`,
      timeout: 10000,
      stdio: ['pipe', 'ignore', 'ignore'],
    })
    assert.equal(setup.status, 0, 'Could not create a temporary keychain')
    // Only the test wrapper adds an explicit path to each command. Never
    // issue a lookup, save or delete against the user's default keychain.
    const spawn = childProcess.spawn
    t.mock.method(childProcess, 'spawn', (bin, args, options) => {
      if (args[0] !== '-i') return spawn(bin, [...args, file], options)
      const child = spawn(bin, args, options)
      const end = child.stdin.end.bind(child.stdin)
      child.stdin.end = (input) => end(input.trimEnd() + ' ' + file + '\n')
      return child
    })
    const key = token()
    assert.equal(await loadKey('openai'), '')
    await saveKey('openai', '', key)
    assert.ok((await loadKey('openai')) === key)
    const replacement = token().repeat(40)
    await saveKey('openai', '', replacement)
    assert.ok((await loadKey('openai')) === replacement)
    await saveKey('custom', base, key)
    assert.equal(await loadKey('custom', base + '/other'), '')
    assert.ok((await loadKey('custom', base)) === key)
    await removeKey('custom', base)
    await removeKey('openai')
    // Real loopback HTTP, same native request path, only a disposable test credential.
    const sample = JSON.parse(await readFile('public/samples/orbit.json', 'utf8'))
    const raw = { ...sample, application: '' }
    let authorized = 0
    const server = createServer(async (req, res) => {
      if (req.headers.authorization !== 'Bearer ' + key) {
        res.writeHead(401)
        res.end()
        return
      }
      authorized++
      if (req.url === '/v1/models')
        res.end(JSON.stringify({ data: [{ id: 'test-vision', input_modalities: ['image'] }] }))
      else if (req.url === '/v1/chat/completions') {
        for await (const _ of req) {
        }
        res.end(
          JSON.stringify({ model: 'test-vision', choices: [{ message: { content: JSON.stringify(raw) } }] }),
        )
      } else {
        res.writeHead(404)
        res.end()
      }
    })
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    t.after(() => server.close())
    const route = { provider: 'custom', baseUrl: 'http://127.0.0.1:' + server.address().port + '/v1' }
    const linked = await processRequest({ type: 'connect', route, key })
    assert.equal(linked.catalog.models[0].id, 'test-vision')
    await assert.rejects(processRequest({ type: 'connect', route, key: 'rejected-key' }), /密钥无效/)
    const jpeg = (
      await (await import('sharp')).default('public/samples/orbit.webp').resize(240).jpeg().toBuffer()
    ).toString('base64')
    const result = await processRequest({
      type: 'analyze',
      route: { ...route, model: 'test-vision', effort: 'medium' },
      images: [jpeg],
      mode: 'quick',
      lens: '综合',
      note: '',
      project: '',
      palette: [],
    })
    assert.equal(authorized, 3)
    assert.equal(result.engine.actualModel, 'test-vision')
    assert.ok(!JSON.stringify([linked, result]).includes(key))
    await processRequest({ type: 'forget', route })
    await assert.rejects(processRequest({ type: 'connect', route }), /尚未保存/)
    assert.equal(await loadKey('openai'), '')
  },
)
