import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const platform = process.argv.includes('--windows') || process.platform === 'win32' ? 'Windows' : 'macOS'
const name = 'Refloupe-' + version + '-' + platform
const archive = resolve('release', name + '.zip')
const digest = createHash('sha256')
  .update(await readFile(archive))
  .digest('hex')
assert.equal(digest, (await readFile(archive + '.sha256', 'utf8')).trim().split(' ')[0])
const dir = await mkdtemp(join(tmpdir(), 'Refloupe 集成测试 '))
try {
  if (process.platform === 'darwin') {
    execFileSync('/usr/bin/ditto', ['-x', '-k', '--norsrc', archive, dir])
  } else if (process.platform === 'win32') {
    const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    execFileSync(
      ps,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        // A PowerShell 7 parent can pass its archive module to Windows PowerShell
        // 5.1. Use the two-argument .NET API present in both runtimes.
        "$ErrorActionPreference = 'Stop'\n" +
          'Add-Type -AssemblyName System.IO.Compression.FileSystem\n' +
          '[System.IO.Compression.ZipFile]::ExtractToDirectory($env:ZIP_SOURCE, $env:ZIP_DEST)',
      ],
      { env: { ...process.env, ZIP_SOURCE: archive, ZIP_DEST: dir } },
    )
  } else {
    execFileSync('unzip', ['-q', archive, '-d', dir])
  }
  const bundle = join(dir, name)
  for (const action of ['安装', '移除']) {
    const file = join(bundle, 'bridge', action + '分析助手')
    await access(file + (platform === 'Windows' ? '.cmd' : '.command'), platform === 'Windows' ? 0 : 1)
  }
  const env = { ...process.env, REFLOUPE_BUNDLE: bundle }
  for (const file of [
    'browser',
    'popup',
    'retry',
    'models',
    'installed',
    'theme',
    'windows-ui',
    ...(process.argv.includes('--no-clip') ? [] : ['clip']),
    ...(process.argv.includes('--native') ? ['preview'] : []),
  ]) {
    execFileSync(process.execPath, ['tests/' + file + '.mjs'], { env, stdio: 'inherit' })
  }
  console.log(name, '安装包测试通过', digest)
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 3 })
}
