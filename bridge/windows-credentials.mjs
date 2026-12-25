import childProcess from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import fs, { mkdir, open, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { HOST } from './identity.mjs'

const maxBytes = 16 * 1024

// Windows can briefly lock a destination while another host replaces it.
// Retry only the file operation, keeping the previous key intact throughout.
async function retryBusy(operation) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation()
    } catch (error) {
      if (attempt >= 6 || !['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(error.code)) throw error
      await delay(10 * 2 ** attempt + Math.floor(Math.random() * 15))
    }
  }
}

async function readSealed(path) {
  const file = await open(path, 'r').catch((err) => {
    if (err.code !== 'ENOENT') throw err
  })
  if (!file) return
  try {
    const { size } = await file.stat()
    if (!size || size > maxBytes) throw Error()
    return await file.readFile()
  } finally {
    await file.close()
  }
}

// Only a fixed script goes on the command line. The two lines on stdin carry
// the account binding and the data, both encoded to survive any console locale.
function dpapi(protect, binding, data) {
  const root = process.env.SystemRoot
  if (!root || !isAbsolute(root)) throw Error()
  const bin = join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$entropy = [Convert]::FromBase64String([Console]::ReadLine())
$data = [Convert]::FromBase64String([Console]::ReadLine())
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
$result = [System.Security.Cryptography.ProtectedData]::${protect ? 'Protect' : 'Unprotect'}($data, $entropy, $scope)
[Console]::OpenStandardOutput().Write($result, 0, $result.Length)
`
  return new Promise((resolve, reject) => {
    const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script]
    const child = childProcess.spawn(bin, args, {
      windowsHide: true,
      shell: false,
      stdio: ['pipe', 'pipe', 'ignore'],
      timeout: 30000,
      killSignal: 'SIGKILL',
    })
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.stdout.on('error', reject)
    let result = Buffer.alloc(0)
    child.stdout.on('data', (chunk) => {
      if (result.length + chunk.length > maxBytes) {
        child.kill('SIGKILL')
        reject()
        return
      }
      result = Buffer.concat([result, chunk])
    })
    child.on('close', (code) => {
      if (code !== 0 || !result.length) reject()
      else resolve(result)
    })
    child.stdin.end(binding.toString('base64') + '\n' + data.toString('base64') + '\n')
  })
}

export async function windowsCredential(action, account, key) {
  try {
    const root = process.env.LOCALAPPDATA
    if (!root || !isAbsolute(root)) throw Error()
    const dir = join(root, 'Refloupe', 'credentials')
    // DPAPI also authenticates this binding, so copying a file to a different
    // provider or endpoint cannot make us send a key to that destination.
    const binding = createHash('sha256')
      .update(HOST + '.api.' + account)
      .digest()
    const file = join(dir, binding.toString('hex') + '.dpapi')
    if (action === 'remove') return await retryBusy(() => rm(file, { force: true }))
    if (action === 'load') {
      const sealed = await retryBusy(() => readSealed(file))
      if (!sealed) return ''
      return (await dpapi(false, binding, sealed)).toString('utf8')
    }
    if (action !== 'save') throw Error()
    const sealed = await dpapi(true, binding, Buffer.from(key, 'ascii'))
    await retryBusy(() => mkdir(dir, { recursive: true }))
    // Multiple native host processes may save simultaneously. Publish only a
    // complete encrypted file and never truncate an existing key in place.
    const temp = file + '.' + randomUUID() + '.tmp'
    try {
      await writeFile(temp, sealed, { flag: 'wx', mode: 0o600 })
      await retryBusy(() => fs.rename(temp, file))
    } catch (error) {
      await retryBusy(() => rm(temp, { force: true }))
      throw error
    }
  } catch {
    // Never forward process output, input, file paths or underlying errors.
    throw Error('无法处理密钥。请确认 Windows PowerShell 可用，且当前用户有权访问本地应用数据。')
  }
}
