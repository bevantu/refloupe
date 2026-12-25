import childProcess from 'node:child_process'
import fs from 'node:fs/promises'
import { isAbsolute, win32 } from 'node:path'

const macCandidates = [
  '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
  '/Applications/Codex.app/Contents/Resources/codex',
  '/opt/homebrew/bin/codex',
  '/usr/local/bin/codex',
]

// Ignore empty, relative and UNC search entries. We never launch a .cmd,
// .bat or .ps1 shim, or pass an extension-provided argument to a shell.
const localPath = (path) => typeof path === 'string' && /^[a-z]:[\\/][^:"<>|?*\x00-\x1f]*$/i.test(path)
const windowsExe = (path) => localPath(path) && /\.exe$/i.test(path)

// Desktop builds unpack the actual CLI into a versioned directory on first launch.
async function desktopBins(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
  const builds = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && /^[\da-f]{8,64}$/i.test(entry.name))
      .map(async ({ name }) => {
        const file = win32.join(dir, name, 'codex.exe')
        const stat = await fs.stat(file).catch(() => null)
        if (stat?.isFile()) return { file, time: stat.mtimeMs }
      }),
  )
  return builds
    .filter(Boolean)
    .sort((a, b) => b.time - a.time)
    .map((entry) => entry.file)
}

export async function windowsCandidates(env = process.env, arch = process.arch) {
  if (env.REFLOUPE_CODEX) return windowsExe(env.REFLOUPE_CODEX) ? [win32.normalize(env.REFLOUPE_CODEX)] : []
  const paths = new Map()
  const add = (dir, ...parts) => {
    if (!localPath(dir)) return
    const file = win32.join(dir, ...parts, 'codex.exe')
    paths.set(file.toLowerCase(), file)
  }
  const { LOCALAPPDATA, USERPROFILE, APPDATA } = env
  add(env.CODEX_INSTALL_DIR)
  add(LOCALAPPDATA, 'Programs/OpenAI/Codex/bin')
  add(env.CODEX_HOME || (USERPROFILE && win32.join(USERPROFILE, '.codex')), 'packages/standalone/current/bin')
  add(USERPROFILE, '.local/bin')
  if (localPath(LOCALAPPDATA)) {
    const desktop = win32.join(LOCALAPPDATA, 'OpenAI/Codex/bin')
    add(desktop)
    for (const bin of await desktopBins(desktop)) add(win32.dirname(bin))
    add(LOCALAPPDATA, 'Programs/Codex/resources')
  }
  add(env.ProgramFiles, 'Codex/resources')

  // npm's native optional dependency may be nested or hoisted. Older versions
  // place the binary under vendor/<target>/codex instead of vendor/<target>/bin.
  const prefixes = new Set([env.NPM_CONFIG_PREFIX, APPDATA && win32.join(APPDATA, 'npm')])
  for (const part of (env.PATH || '').split(';')) {
    const dir = part.trim().replace(/^"(.*)"$/, '$1')
    if (!localPath(dir)) continue
    add(dir)
    if (
      await fs.stat(win32.join(dir, 'codex.cmd')).then(
        (s) => s.isFile(),
        () => false,
      )
    )
      prefixes.add(dir)
  }
  const target = (arch === 'arm64' ? 'aarch64' : 'x86_64') + '-pc-windows-msvc'
  const pkg = 'codex-win32-' + (arch === 'arm64' ? 'arm64' : 'x64')
  for (const prefix of prefixes) {
    if (!localPath(prefix)) continue
    const scope = win32.join(prefix, 'node_modules/@openai')
    for (const source of ['codex/node_modules/@openai/' + pkg, pkg, 'codex']) {
      for (const folder of ['bin', 'codex']) add(scope, source, 'vendor', target, folder)
    }
  }
  return [...paths.values()]
}

// Use the same restricted environment for the login probe, catalog and analysis.
// In particular, do not inherit provider credentials or shell startup options.
export function startCodex(bin, args, cwd, stderr = 'pipe') {
  if (process.platform === 'win32' ? !windowsExe(bin) : !isAbsolute(bin)) throw Error('Codex 路径无效。')
  const env = {}
  for (const key of [
    'PATH',
    'HOME',
    'LANG',
    'USER',
    'LOGNAME',
    'TMPDIR',
    'CODEX_HOME',
    'HTTPS_PROXY',
    'HTTP_PROXY',
    'ALL_PROXY',
    'NO_PROXY',
    'https_proxy',
    'http_proxy',
    'all_proxy',
    'no_proxy',
    'SSL_CERT_FILE',
    'NODE_EXTRA_CA_CERTS',
    'SystemRoot',
    'SystemDrive',
    'WINDIR',
    'COMSPEC',
    'PATHEXT',
    'ProgramFiles',
    'PROGRAMDATA',
    'APPDATA',
    'LOCALAPPDATA',
    'USERPROFILE',
    'USERNAME',
    'HOMEDRIVE',
    'HOMEPATH',
    'TEMP',
    'TMP',
  ]) {
    if (process.env[key]) env[key] = process.env[key]
  }
  return childProcess.spawn(bin, args, {
    cwd,
    env,
    stdio: ['pipe', 'pipe', stderr],
    shell: false,
    windowsHide: true,
  })
}

export async function findCodex(cwd, signal) {
  if (signal?.aborted) throw Error('已取消分析。')
  const custom = process.env.REFLOUPE_CODEX
  const windows = process.platform === 'win32'
  const candidates = windows ? await windowsCandidates() : custom ? [custom] : macCandidates
  let found = false
  for (const bin of candidates) {
    if (signal?.aborted) throw Error('已取消分析。')
    if (!isAbsolute(bin)) continue
    try {
      await fs.access(bin, fs.constants.X_OK)
    } catch {
      continue
    }
    found = true
    try {
      const status = await runCodex(bin, ['login', 'status'], cwd, '', 8000, signal)
      if (status.code !== 0 || !/logged in using chatgpt/i.test(status.output)) continue
      const help = await runCodex(bin, ['exec', '--help'], cwd, '', 8000, signal)
      const flags = ['--output-schema', '--no-subagents', '--ignore-user-config', '--ephemeral']
      if (help.code === 0 && flags.every((flag) => help.output.includes(flag))) return bin
    } catch (error) {
      // A stale Windows alias may exist even after an app has been uninstalled.
      if (!windows || custom || signal?.aborted) throw error
    }
  }
  if (custom && !found)
    throw Error(
      windows ? '请将 REFLOUPE_CODEX 指向本机 Codex 的 .exe 完整路径。' : '请检查 REFLOUPE_CODEX 路径。',
    )
  if (found) throw Error('请打开新版 Codex 并用 ChatGPT 登录，然后重新检测。')
  throw Error(
    windows
      ? '请在 Windows 上安装并打开新版 Codex，用 ChatGPT 登录后重试。'
      : '未找到 Codex，请安装新版 ChatGPT 或 Codex。',
  )
}

const stop = (child) => {
  if (child && child.exitCode === null) child.kill('SIGKILL')
}
export function runCodex(bin, args, cwd, input = '', timeout = 9000, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Error('已取消分析。'))
    const child = startCodex(bin, args, cwd)
    const abort = () => stop(child)
    signal?.addEventListener('abort', abort, { once: true })
    let output = '',
      header = '',
      timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      stop(child)
    }, timeout)
    const collect = (data) => {
      if (header.length < 4500) header = (header + data.toString('utf8')).slice(0, 4500)
      output = (output + data.toString('utf8')).slice(-32000)
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.stdin.on('error', () => {})
    child.stdin.end(input)
    child.on('error', () => reject(Error('无法启动 Codex，请检查本机安装。')))
    child.on('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      if (timedOut) reject(Error('分析超时，请尝试快速模式或减少图片数量。'))
      else if (signal?.aborted) reject(Error('已取消分析。'))
      else resolve({ code, output, header })
    })
  })
}
