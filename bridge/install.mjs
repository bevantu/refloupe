import { access, mkdir, writeFile, readFile, copyFile, chmod, unlink, rmdir } from 'node:fs/promises'
import { join, dirname, isAbsolute } from 'node:path'
import { homedir } from 'node:os'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { EXTENSION_ID, HOST } from './identity.mjs'
import { installWindows } from './windows-install.mjs'
const source = dirname(fileURLToPath(import.meta.url))
export const files = [
  'host.mjs',
  'contract.mjs',
  'models.mjs',
  'api.mjs',
  'credentials.mjs',
  'windows-credentials.mjs',
  'codex.mjs',
  'subscription.mjs',
  'identity.mjs',
]
export const quote = (str) => "'" + str.replaceAll("'", "'\\''") + "'"
export async function install({
  root = join(homedir(), 'Library', 'Application Support'),
  browser = 'Google/Chrome',
  remove = false,
} = {}) {
  const dir = join(root, 'Refloupe', 'bridge')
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
    description: 'Refloupe · 本机模型连接',
    path: launcher,
    type: 'stdio',
    allowed_origins: ['chrome-extension://' + EXTENSION_ID + '/'],
  }
  await writeFile(path, JSON.stringify(descriptor, null, 2), { mode: 0o600 })
}
export const knownBrowsers = [
  'Google/Chrome',
  'Google/Chrome Beta',
  'Google/Chrome Canary',
  'Chromium',
  'Arc/User Data',
  'BraveSoftware/Brave-Browser',
  'Microsoft Edge',
  'Vivaldi',
]
export async function detectBrowsers(root = join(homedir(), 'Library', 'Application Support')) {
  const detected = ['Google/Chrome']
  for (const browser of knownBrowsers) {
    if (browser === 'Google/Chrome') continue
    try {
      await access(join(root, browser))
      detected.push(browser)
    } catch {}
  }
  return detected
}
function validBrowserPath(browser) {
  if (typeof browser !== 'string' || !browser.trim() || isAbsolute(browser)) {
    throw Error('浏览器目录参数无效。')
  }
  const parts = browser.split(/[\\/]/)
  if (parts.some((part) => !part || part === '.' || part === '..')) {
    throw Error('浏览器目录参数无效。')
  }
  return browser
}
export async function installAll({
  root = join(homedir(), 'Library', 'Application Support'),
  browsers,
  remove = false,
} = {}) {
  const targets = browsers?.length
    ? browsers.map(validBrowserPath)
    : remove
      ? [...knownBrowsers]
      : await detectBrowsers(root)
  for (const browser of targets) {
    await install({ root, browser, remove })
  }
  return targets
}
async function main() {
  const args = process.argv.slice(2)
  const remove = args.includes('--remove')
  let explicit = ''
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--browser') {
      explicit = args[i + 1] || ''
      if (!explicit) throw Error('请提供 --browser 的目录名称。')
      i++
    } else if (args[i].startsWith('--browser=')) {
      explicit = args[i].slice('--browser='.length)
      if (!explicit) throw Error('请提供 --browser 的目录名称。')
    }
  }
  if (!['darwin', 'win32'].includes(process.platform)) throw Error('分析助手支持 Windows 和 macOS。')
  if (process.platform === 'win32' && explicit) throw Error('Windows 会自动配置浏览器，无需指定目录。')
  if (!remove && parseInt(process.versions.node) < 22) throw Error('需要 Node.js 22 或更新版本。')
  const targets =
    process.platform === 'win32'
      ? await installWindows({ source, files, remove })
      : await installAll({ browsers: explicit ? [explicit] : undefined, remove })
  console.log(
    remove
      ? '已移除本机配套程序（' + targets.join('、') + '），灵感库保持不变。'
      : 'Refloupe 本机配套程序已就绪（' + targets.join('、') + '）。请在灵感库的「设置」里连接大模型。',
  )
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
