import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { unzipSync, zipSync } from 'fflate'
import { files as runtime } from '../bridge/install.mjs'
import './build.mjs'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
assert.equal(version, manifest.version)
assert.match(version, /^\d+\.\d+\.\d+$/)
assert.ok((await readFile('bridge/subscription.mjs', 'utf8')).includes("version: '" + version + "'"))
const common = [
  ...[
    'library.html',
    'library.js',
    'library.css',
    'popup.html',
    'popup.js',
    'popup.css',
    'content.js',
    'worker.js',
    'theme-init.js',
    'manifest.json',
    'logo.svg',
    ...Object.values(manifest.icons),
    'samples/orbit.json',
    'samples/orbit.webp',
    'samples/studio.webp',
    'samples/ridge.webp',
    'react-LICENSE.txt',
    'react-dom-LICENSE.txt',
    'lucide-react-LICENSE.txt',
  ].map((name) => 'extension/' + name),
  ...[...runtime, 'install.mjs', 'windows-install.mjs'].map((name) => 'bridge/' + name),
  'LICENSE',
  '使用指南.md',
  '开始使用.txt',
]

const out = 'release'
await mkdir(out, { recursive: true })
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
for (const [platform, suffix] of [
  ['Windows', '.cmd'],
  ['macOS', '.command'],
]) {
  const bundle = 'Refloupe-' + version + '-' + platform
  const name = bundle + '.zip'
  const contents = {}
  for (const file of [...common, 'bridge/安装分析助手' + suffix, 'bridge/移除分析助手' + suffix]) {
    const relative = file === 'LICENSE' || file.includes('/') ? file : 'docs/' + file
    let data = await readFile(relative)
    // Keep Windows batch files and Mac shell scripts runnable even on a
    // checkout with autocrlf. ZIP names are UTF-8 on both platforms.
    if (file.endsWith(suffix)) {
      const eol = platform === 'Windows' ? '\r\n' : '\n'
      data = Buffer.from(data.toString().replace(/\r?\n/g, eol))
    }
    const mode = file.endsWith('.command') ? 0o100755 : 0o100644
    contents[bundle + '/' + file] = [data, { os: 3, attrs: mode * 65536 }]
  }
  const archive = join(out, name)
  const temp = archive + '.' + process.pid + '.tmp'
  try {
    await writeFile(temp, zipSync(contents))
    const bytes = await readFile(temp)
    const unpacked = unzipSync(bytes)
    assert.deepEqual(Object.keys(unpacked).sort(), Object.keys(contents).sort())
    for (const [key, [original]] of Object.entries(contents)) assert.equal(sha(unpacked[key]), sha(original))
    const checksum = sha(bytes)
    await rename(temp, archive)
    await writeFile(archive + '.sha256', checksum + '  ' + name + '\n')
    console.log('已逐一核对解压后的 ' + Object.keys(contents).length + ' 个文件。', name, checksum)
  } finally {
    await rm(temp, { force: true })
  }
}
