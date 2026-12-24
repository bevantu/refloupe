import { access, copyFile, mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import './build.mjs'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
assert.equal(version, manifest.version)
assert.match(version, /^\d+\.\d+\.\d+$/)
assert.ok((await readFile('bridge/subscription.mjs', 'utf8')).includes("version: '" + version + "'"))
if (process.platform !== 'darwin') throw Error('请在 macOS 上制作发布包。')
const bundle = 'Refloupe-' + version + '-macOS'
const files = [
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
  ...[
    'contract.mjs',
    'models.mjs',
    'api.mjs',
    'credentials.mjs',
    'subscription.mjs',
    'host.mjs',
    'identity.mjs',
    'install.mjs',
    '安装分析助手.command',
    '移除分析助手.command',
  ].map((name) => 'bridge/' + name),
  'LICENSE',
  '使用指南.md',
  '开始使用.txt',
]
const out = 'release'
await mkdir(out, { recursive: true })
const temp = await mkdtemp(join(out, '.build-'))
const stage = join(temp, bundle)
const name = bundle + '.zip'
const archive = join(temp, name)
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
try {
  for (const relative of files) {
    const path = join(stage, relative)
    await mkdir(dirname(path), { recursive: true })
    await copyFile(relative === 'LICENSE' || relative.includes('/') ? relative : 'docs/' + relative, path)
  }
  execFileSync('/usr/bin/ditto', ['-c', '-k', '--norsrc', '--keepParent', stage, archive])
  const check = join(temp, 'check')
  await mkdir(check)
  execFileSync('/usr/bin/ditto', ['-x', '-k', '--norsrc', archive, check])
  const unpacked = join(check, bundle)
  const members = (await readdir(unpacked, { recursive: true, withFileTypes: true }))
    .filter((f) => !f.isDirectory())
    .map((f) => join(f.parentPath, f.name).slice(unpacked.length + 1))
  assert.deepEqual(members.sort(), [...files].sort())
  for (const f of files) {
    assert.equal(sha(await readFile(join(stage, f))), sha(await readFile(join(unpacked, f))))
    if (f.endsWith('.command')) await access(join(unpacked, f), 1)
  }
  const checksum = sha(await readFile(archive))
  await rename(archive, join(out, name))
  await writeFile(join(out, name + '.sha256'), checksum + '  ' + name + '\n')
  console.log('已核对解压后的 ' + files.length + ' 个文件及安装助手权限。', name, checksum)
} finally {
  await rm(temp, { recursive: true, force: true })
}
