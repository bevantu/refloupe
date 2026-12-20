import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const name = 'Design-Lens-' + version + '-macOS'
const archive = 'release/' + name + '.zip'
const digest = createHash('sha256')
  .update(await readFile(archive))
  .digest('hex')
assert.equal(digest, (await readFile(archive + '.sha256', 'utf8')).trim().split(' ')[0])
const dir = await mkdtemp(join(tmpdir(), 'Design Lens 集成测试 '))
try {
  execFileSync('/usr/bin/ditto', ['-x', '-k', '--norsrc', archive, dir])
  const bundle = join(dir, name)
  const env = { ...process.env, DESIGN_LENS_BUNDLE: bundle }
  for (const file of [
    'browser',
    'popup',
    'retry',
    'models',
    'clip',
    ...(process.argv.includes('--native') ? ['preview'] : []),
  ]) {
    execFileSync(process.execPath, ['tests/' + file + '.mjs'], { env, stdio: 'inherit' })
  }
  console.log('安装包测试通过', digest)
} finally {
  await rm(dir, { recursive: true, force: true })
}
