import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFile, mkdtemp, mkdir, access, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { site, splitTags, validUrl, sourceFor } from '../src/shared/model.ts'
import { assetUrl, allowAsset } from '../src/shared/sites.ts'
import { paletteOf } from '../src/shared/image.ts'
import { brief, isReport } from '../bridge/contract.mjs'
import { detectBrowsers, install, installAll, quote } from '../bridge/install.mjs'
import { EXTENSION_ID, HOST } from '../bridge/identity.mjs'
import { frame, validate } from '../bridge/host.mjs'
const sample = JSON.parse(await readFile('public/samples/orbit.json', 'utf8'))
test('Five sites and their image hosts are restricted, no broad web permissions', async () => {
  const manifest = JSON.parse(await readFile('public/manifest.json', 'utf8'))
  assert.equal(manifest.content_scripts[0].matches.length, 5)
  assert.ok(manifest.host_permissions.every((h) => h.startsWith('https://') && !h.startsWith('https://*/')))
  assert.equal(site('https://www.behance.net/gallery/1'), 'Behance')
  assert.equal(site('https://dribbble.com.evil.test/shots/12'), undefined)
  assert.equal(site('http://layers.to'), undefined)
  assert.ok(allowAsset('Layers', 'https://layers-r2.com/image.webp?a=2'))
  assert.ok(allowAsset('Behance', 'https://mir-s3-cdn-cf.behance.net/project.jpg'))
  assert.ok(allowAsset('Mobbin', 'https://mobbin.com/a.png'))
  assert.ok(!allowAsset('Dribbble', 'https://layers-r2.com/image.webp'))
  assert.ok(!allowAsset('Dribbble', 'https://dribbble.com:3000/'))
  assert.ok(!allowAsset('Awwwards', 'https://evilawwwards.com/'))
  assert.ok(!allowAsset('Mobbin', 'https://mobbin.com@other.com/'))
  assert.ok(!assetUrl('Mobbin', 'https://mobbin.com/_next/image?url=https://other.site'))
})
test('Private URL parameters, invalid links, tag duplicates and controls', () => {
  assert.equal(validUrl('javascript:alert(1)'), '')
  assert.equal(validUrl('chrome-extension://abc/'), '')
  assert.equal(validUrl('https://me:secret@host/'), '')
  assert.equal(
    validUrl('https://example.org/?foo=1&token=x&access_token=a&X-Amz-Date=x&utm_source=b'),
    'https://example.org/?foo=1',
  )
  assert.equal(validUrl('https://example.org/work#access_token=redacted'), 'https://example.org/work')
  assert.equal(validUrl('https://example.org/work#step-3'), 'https://example.org/work#step-3')
  assert.equal(sourceFor('https://www.example.org/'), 'example.org')
  assert.deepEqual(splitTags(' 视觉， 极简, 视觉 #动态、构图'), ['视觉', '极简', '动态', '构图'])
  assert.equal(splitTags('x'.repeat(500))[0].length, 26)
})
test('Palette ranks visible color clusters and handles white and transparent areas', () => {
  const data = Uint8ClampedArray.from([255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 255, 0, 0, 255])
  assert.deepEqual(paletteOf(data), ['#FFFFFF', '#FF0000'])
  assert.equal(paletteOf(new Uint8ClampedArray(16)).length, 0)
})
test('Reports include every required field and reject empty or malformed responses', () => {
  assert.ok(isReport(sample))
  for (const k of Object.keys(sample)) assert.equal(isReport({ ...sample, [k]: null }), false)
  assert.equal(isReport({ ...sample, techniques: [{ term: 'x' }] }), false)
  assert.equal(isReport({ ...sample, steps: [] }), false)
  const saved = sample.techniques[0]
  assert.ok(isReport({ ...sample, techniques: [{ ...saved, spot: undefined }] }))
  for (const spot of [
    { image: 8, x: 0, y: 1 },
    { image: 1, x: -5, y: 8 },
    { image: 1, x: 19, y: '0' },
  ])
    assert.equal(isReport({ ...sample, techniques: [{ ...saved, spot }] }), false)
  const request = brief({
    lens: 'UX 体验',
    mode: 'deep',
    project: '音乐学习',
    amount: 3,
    note: '排版',
    palette: ['#000000'],
    combine: true,
  })
  assert.match(request, /多件独立作品/)
  assert.match(request, /音乐学习/)
  assert.match(request, /推断/)
  assert.match(request, /不要使用工具/)
})
test('Native messages have valid UTF-8 byte lengths, a single whitelisted request and bounded images', () => {
  const data = {
    type: 'analyze',
    lens: '综合',
    project: '项目',
    mode: 'quick',
    note: '',
    images: ['/9j/'],
    palette: ['#FF0000'],
  }
  const framed = frame(data)
  assert.equal(framed.readUInt32LE(), framed.length - 4)
  assert.deepEqual(JSON.parse(framed.subarray(4).toString()), data)
  assert.throws(() => frame('x'.repeat(1048576)))
  assert.ok(validate(data))
  assert.deepEqual(validate({ type: 'status', args: 'other' }), { type: 'status' })
  for (const patch of [
    { images: [] },
    { images: Array(7).fill('/9j/') },
    { images: ['not-a-jpeg'] },
    { lens: '__proto__' },
    { mode: 'untrusted' },
    { type: 'exec' },
    { project: 'a'.repeat(1601) },
    { palette: ['not-a-color'] },
  ])
    assert.throws(() => validate({ ...data, ...patch }))
})
test('Native registration binds one extension and can be removed cleanly without touching the browser profile', async () => {
  const root = await mkdtemp(join(tmpdir(), "test lens setup ' "))
  try {
    await install({ root })
    const path = join(root, 'Google/Chrome/NativeMessagingHosts', HOST + '.json')
    const manifest = JSON.parse(await readFile(path, 'utf8'))
    assert.deepEqual(manifest.allowed_origins, ['chrome-extension://' + EXTENSION_ID + '/'])
    const launcher = await readFile(manifest.path, 'utf8')
    assert.ok(launcher.includes(quote(join(root, 'Design Lens/bridge/host.mjs'))))
    await access(manifest.path, 1)
    await install({ root })
    await install({ root, remove: true })
    await install({ root, remove: true })
    await assert.rejects(access(path))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
test('detectBrowsers and installAll support multiple Chromium browsers and clean removal', async () => {
  const root = await mkdtemp(join(tmpdir(), 'test-lens-multi-browser-'))
  try {
    await mkdir(join(root, 'Arc/User Data'), { recursive: true })
    await mkdir(join(root, 'BraveSoftware/Brave-Browser'), { recursive: true })
    const detected = await detectBrowsers(root)
    assert.deepEqual(detected, ['Google/Chrome', 'Arc/User Data', 'BraveSoftware/Brave-Browser'])
    const installed = await installAll({ root })
    assert.deepEqual(installed, detected)
    for (const browser of detected) {
      const path = join(root, browser, 'NativeMessagingHosts', HOST + '.json')
      const manifest = JSON.parse(await readFile(path, 'utf8'))
      assert.deepEqual(manifest.allowed_origins, ['chrome-extension://' + EXTENSION_ID + '/'])
      assert.equal(manifest.path, join(root, 'Design Lens/bridge/run'))
    }
    await assert.rejects(installAll({ root, browsers: ['../outside'] }))
    await assert.rejects(installAll({ root, browsers: ['/tmp/abs'] }))
    await installAll({ root, remove: true })
    for (const browser of detected) {
      await assert.rejects(access(join(root, browser, 'NativeMessagingHosts', HOST + '.json')))
    }
    await assert.rejects(access(join(root, 'Design Lens/bridge')))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
test('Archive uses slices for large libraries, detects truncation and preserves Chinese text', async () => {
  const { createArchive, readArchive } = await import('../src/shared/archive.ts')
  const blob = new Blob([new Uint8Array([2, 10, 0, 19, 255, 117])], { type: 'image/png' })
  const one = { id: 'one', blob }
  const library = {
    items: [{ title: '参考作品 + 画面' }],
    folders: [],
    shots: [one, { ...one, id: 'two' }],
    mastered: ['越界构图', '视觉平衡'],
  }
  const binary = await createArchive(library, 0)
  assert.equal(binary.extension, '.lens')
  const read = await readArchive(binary.file)
  assert.deepEqual(read.items, library.items)
  assert.deepEqual(read.mastered, library.mastered)
  for (const img of read.images) {
    assert.equal(img.blob.type, blob.type)
    assert.deepEqual(await img.blob.arrayBuffer(), await blob.arrayBuffer())
  }
  await assert.rejects(readArchive(binary.file.slice(0, -1)))
  await assert.rejects(readArchive(new Blob([binary.file, 'x'])))
  await assert.rejects(readArchive(binary.file.slice(0, 10)))
  const small = await createArchive(library)
  assert.equal(small.extension, '.json')
  const smallRead = await readArchive(small.file)
  assert.deepEqual(smallRead.items, library.items)
  assert.deepEqual(smallRead.mastered, library.mastered)
})
