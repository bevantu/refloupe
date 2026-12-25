import childProcess from 'node:child_process'
import { createHash } from 'node:crypto'
import { HOST } from './identity.mjs'
import { endpoint } from './models.mjs'
import { windowsCredential } from './windows-credentials.mjs'

const service = HOST + '.api'
const notFound = 44 // errSecItemNotFound (-25300) as an 8-bit process exit code

// A single command for security -i must fit in 4096 bytes, including the hex data.
export function validApiKey(value) {
  return typeof value === 'string' && /^[\x21-\x7e]{1,1800}$/.test(value)
}

function identity(provider, baseUrl) {
  if (['openai', 'gemini', 'deepseek'].includes(provider) && baseUrl === '') return provider
  if (provider !== 'custom') throw Error('密钥与服务商不匹配。')
  // Bind a custom key to the full destination, including port and path. Don't
  // expose even the endpoint in the Keychain account name or process arguments.
  return 'custom-' + createHash('sha256').update(endpoint(baseUrl)).digest('hex')
}

async function security(args, input) {
  try {
    return await new Promise((resolve, reject) => {
      const child = childProcess.spawn('/usr/bin/security', args, {
        stdio: ['pipe', args[0] === 'find-generic-password' ? 'pipe' : 'ignore', 'ignore'],
        shell: false,
        timeout: 30000,
        killSignal: 'SIGKILL',
      })
      let output = ''
      child.stdout?.on('data', (chunk) => {
        output += chunk.toString('utf8')
        if (output.length > 2048) child.kill('SIGKILL')
      })
      child.on('error', reject)
      child.stdin.on('error', reject)
      child.on('close', (code) => {
        if (code === notFound && !input) resolve('')
        else if (code !== 0) reject()
        else resolve(output.replace(/\r?\n$/, ''))
      })
      child.stdin.end(input)
    })
  } catch {
    // Never include stdout, stderr, command input or the underlying process error.
    throw Error('无法访问 Mac 钥匙串，请检查是否已解锁并允许访问。')
  }
}

export async function saveKey(provider, baseUrl = '', key) {
  const account = identity(provider, baseUrl)
  if (!validApiKey(key)) throw Error('密钥应为 1 至 1800 个可见英文字符，不能含空格或换行。')
  if (process.platform === 'win32') return windowsCredential('save', account, key)
  // The CLI only receives "-i" in argv. Hex on a private pipe keeps even
  // punctuation in custom keys from being parsed as interactive commands.
  const hex = Buffer.from(key, 'ascii').toString('hex')
  await security(['-i'], `add-generic-password -U -s ${service} -a ${account} -X ${hex}\n`)
}

export async function loadKey(provider, baseUrl = '') {
  const account = identity(provider, baseUrl)
  const key =
    process.platform === 'win32'
      ? await windowsCredential('load', account)
      : await security(['find-generic-password', '-s', service, '-a', account, '-w'])
  if (key && !validApiKey(key)) throw Error('已保存的 API 密钥无效，请重新设置。')
  return key
}

export async function removeKey(provider, baseUrl = '') {
  const account = identity(provider, baseUrl)
  if (process.platform === 'win32') return windowsCredential('remove', account)
  await security(['delete-generic-password', '-s', service, '-a', account])
}
