import { execFileSync, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, win32 } from 'node:path'
import { EXTENSION_ID, HOST } from './identity.mjs'

// Chrome-derived browsers also look in the Google\Chrome location. Explicit
// entries cover Chromium and Edge without depending on their fallback order.
export const windowsBrowsers = {
  Chrome: 'Google\\Chrome',
  Edge: 'Microsoft\\Edge',
  Chromium: 'Chromium',
  Brave: 'BraveSoftware\\Brave-Browser',
  Vivaldi: 'Vivaldi',
}

// Work with Unicode paths through .NET, never reg.exe's localized text output.
// Only change the default value of this user's host, and leave other data alone.
const registryScript = `
$ErrorActionPreference = 'Stop'
$settings = ConvertFrom-Json -InputObject $env:REFLOUPE_INSTALL
$root = [Microsoft.Win32.Registry]::CurrentUser
$changed = @()
try {
  foreach ($name in $settings.keys) {
    $key = $root.OpenSubKey($name, $true)
    try {
      $value = if ($key) { $key.GetValue('', $null, 'DoNotExpandEnvironmentNames') }
      if ($null -ne $value -and $value -ne $settings.path) {
        if ($settings.remove) { continue }
        throw 'conflict'
      }
      if ($settings.remove) {
        if ($null -eq $value) { continue }
        $key.DeleteValue('')
        $changed += $name
        if ($key.ValueCount -eq 0 -and $key.SubKeyCount -eq 0) {
          $key.Close()
          $root.DeleteSubKey($name, $false)
        }
      } elseif ($null -eq $value) {
        if (!$key) { $key = $root.CreateSubKey($name) }
        $key.SetValue('', $settings.path, 'String')
        $changed += $name
      }
    } finally { if ($key) { $key.Close() } }
  }
} catch {
  $conflict = $_.Exception.Message -eq 'conflict'
  foreach ($name in $changed) {
    $key = $root.CreateSubKey($name)
    try {
      if ($settings.remove) { $key.SetValue('', $settings.path, 'String') }
      elseif ($key.GetValue('') -eq $settings.path) {
        $key.DeleteValue('')
        if ($key.ValueCount -eq 0 -and $key.SubKeyCount -eq 0) {
          $key.Close()
          $root.DeleteSubKey($name, $false)
        }
      }
    } finally { $key.Close() }
  }
  if ($conflict) { exit 2 }
  exit 1
}`

function register(settings) {
  const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  try {
    execFileSync(ps, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', registryScript], {
      shell: false,
      windowsHide: true,
      stdio: 'ignore',
      timeout: 30000,
      env: { ...process.env, REFLOUPE_INSTALL: JSON.stringify(settings) },
    })
  } catch (error) {
    if (error.status === 2) throw Error('已有其他配套程序，已保留原设置。')
    throw Error(
      '无法配置当前 Windows 用户的浏览器连接，请检查系统是否允许使用 Windows PowerShell 和安装本机助手。',
    )
  }
}

export function windowsLauncher(node) {
  if (!win32.isAbsolute(node) || /["\r\n\0]/.test(node)) throw Error('Node.js 安装路径无效。')
  // Only forward the browser origin. No image, token or prompt goes through cmd.
  return [
    '@echo off',
    'setlocal DisableDelayedExpansion',
    'chcp 65001 >nul',
    '"' + node.replaceAll('%', '%%') + '" "%~dp0host.mjs" "%~1"',
    '',
  ].join('\r\n')
}

// Exercise the same launcher and binary framing the browser will use. No
// account, key, browser or network access is required for a status request.
export function checkLauncher(launcher) {
  const input = Buffer.from('{"type":"status"}')
  const header = Buffer.alloc(4)
  header.writeUInt32LE(input.length)
  const cmd = join(process.env.SystemRoot, 'System32', 'cmd.exe')
  const result = spawnSync(
    cmd,
    ['/d', '/s', '/c', `""%REFLOUPE_RUN%" chrome-extension://${EXTENSION_ID}/ --parent-window=0"`],
    {
      input: Buffer.concat([header, input]),
      cwd: dirname(launcher),
      env: { ...process.env, REFLOUPE_RUN: launcher },
      windowsVerbatimArguments: true,
      windowsHide: true,
      timeout: 15000,
    },
  )
  const data = result.stdout
  if (
    result.status !== 0 ||
    !data ||
    data.length < 5 ||
    data.readUInt32LE() !== data.length - 4 ||
    !JSON.parse(data.subarray(4).toString('utf8')).ok
  ) {
    throw Error('无法启动分析助手，请确认已完整解压安装包并安装 Windows 版 Node.js 22 或更新版本。')
  }
}

async function existing(path) {
  return readFile(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
}

async function discard(path) {
  await unlink(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
}

export async function installWindows({
  source,
  files,
  root = process.env.LOCALAPPDATA,
  remove = false,
  registry = register,
  verify = checkLauncher,
  node = process.execPath,
  host = HOST,
}) {
  if (!root || !isAbsolute(root)) throw Error('无法定位当前 Windows 用户的本地应用目录。')
  if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(host)) throw Error('分析助手名称无效。')
  const dir = join(root, 'Refloupe', 'bridge')
  const launcher = join(dir, 'run.cmd')
  const path = join(dir, host + '.json')
  const keys = Object.values(windowsBrowsers).map(
    (browser) => 'Software\\' + browser + '\\NativeMessagingHosts\\' + host,
  )
  const state = { keys, path, remove }
  const previous = await existing(path)
  if (previous && JSON.parse(previous.toString('utf8')).path !== launcher) {
    throw Error('已有其他配套程序，已保留原设置。')
  }
  if (remove) {
    await registry(state)
    if (previous) {
      for (const item of [launcher, ...files.map((f) => join(dir, f)), path]) await discard(item)
      await rmdir(dir).catch(() => {})
      await rmdir(dirname(dir)).catch(() => {})
    }
  } else {
    const entries = await Promise.all(
      files.map(async (file) => [join(dir, file), await readFile(join(source, file))]),
    )
    entries.push(
      [launcher, windowsLauncher(node)],
      [
        path,
        JSON.stringify(
          {
            name: host,
            description: 'Refloupe · 本机模型连接',
            path: launcher,
            type: 'stdio',
            allowed_origins: ['chrome-extension://' + EXTENSION_ID + '/'],
          },
          null,
          2,
        ),
      ],
    )
    await mkdir(dir, { recursive: true })
    // Replace complete files only. If Windows has a file locked, the failed
    // rename leaves it intact and earlier replacements can still be undone.
    const stage = await mkdtemp(join(dir, '.install-'))
    const temp = join(stage, 'next')
    const backups = []
    try {
      for (const [dest, data] of entries) {
        const old = await existing(dest)
        if (old && !previous) throw Error('安装目录中已有同名文件，已保留原文件。')
        await writeFile(temp, data)
        await rename(temp, dest)
        backups.push([dest, old])
      }
      await verify(launcher)
      await registry(state)
    } catch (error) {
      const restore = await Promise.allSettled(
        backups.map(([dest, old]) => (old ? writeFile(dest, old) : discard(dest))),
      )
      if (restore.some((result) => result.status === 'rejected')) {
        throw Error('有文件被占用，无法完全恢复。请关闭浏览器，再重新运行安装程序。')
      }
      throw error
    } finally {
      await rm(stage, { recursive: true, force: true, maxRetries: 3 })
    }
  }
  return Object.keys(windowsBrowsers)
}
