import { mkdir, writeFile, readFile, copyFile, chmod, unlink, rmdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { EXTENSION_ID, HOST } from './identity.mjs'
const source = dirname(fileURLToPath(import.meta.url))
const files = [
  'host.mjs',
  'contract.mjs',
  'models.mjs',
  'api.mjs',
  'credentials.mjs',
  'subscription.mjs',
  'identity.mjs',
]
export const quote = (str) => "'" + str.replaceAll("'", "'\\''") + "'"
export async function install({
  root = join(homedir(), 'Library', 'Application Support'),
  browser = 'Google/Chrome',
  remove = false,
} = {}) {
  const dir = join(root, 'Design Lens', 'bridge')
  const dest = join(root, browser, 'NativeMessagingHosts')
  const path = join(dest, HOST + '.json')
  const launcher = join(dir, 'run')
  const prior = await readFile(path, 'utf8').catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (prior && JSON.parse(prior).path !== launcher) throw Error('已有其他配套程序，已保留原设置。')
  if (remove) {
    for (const f of [path, launcher, ...files.map((f) => join(dir, f))])
      await unlink(f).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
    await rmdir(dir).catch(() => {})
    await rmdir(dirname(dir)).catch(() => {})
    return
  }
  await mkdir(dir, { recursive: true, mode: 0o700 })
  await mkdir(dest, { recursive: true })
  for (const file of files) await copyFile(join(source, file), join(dir, file))
  const launch = `#!/bin/sh
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
exec ${quote(process.execPath)} ${quote(join(dir, 'host.mjs'))} "$@"
`
  await writeFile(launcher, launch, { mode: 0o700 })
  await chmod(launcher, 0o700)
  const descriptor = {
    name: HOST,
    description: 'Design Lens · 本机模型连接',
    path: launcher,
    type: 'stdio',
    allowed_origins: ['chrome-extension://' + EXTENSION_ID + '/'],
  }
  await writeFile(path, JSON.stringify(descriptor, null, 2), { mode: 0o600 })
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const remove = process.argv.includes('--remove')
  if (process.platform !== 'darwin') throw Error('此安装包仅适用于 macOS。')
  if (!remove && parseInt(process.versions.node) < 22) throw Error('需要 Node.js 22 或更新版本。')
  await install({ remove })
  console.log(
    remove
      ? '已移除本机配套程序，灵感库保持不变。'
      : 'Design Lens 本机配套程序已就绪。请在灵感库的「设置」里连接大模型。',
  )
}
