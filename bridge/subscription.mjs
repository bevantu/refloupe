import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

const modelId = /^[a-zA-Z0-9][\w.:-]{0,119}$/
const levels = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'])
const labels = {
  free: 'Free',
  go: 'Go',
  plus: 'Plus',
  pro: 'Pro',
  prolite: 'Pro Lite',
  pro_lite: 'Pro Lite',
  business: 'Business',
  team: 'Team',
  enterprise: 'Enterprise',
  edu: 'Edu',
}
function modelFrom(entry) {
  const id = entry?.model ?? entry?.id
  if (entry?.hidden || typeof id !== 'string' || !modelId.test(id)) return
  const name = entry.displayName
  const label = typeof name === 'string' && /^[\w .()+:-]{1,120}$/.test(name) && name.trim() ? name.trim() : id
  // Older Codex catalogs omit inputModalities for text+image models.
  const vision =
    entry.inputModalities == null
      ? true
      : Array.isArray(entry.inputModalities)
        ? entry.inputModalities.includes('image')
        : null
  const options = Array.isArray(entry.supportedReasoningEfforts) ? entry.supportedReasoningEfforts : []
  const efforts = [...new Set(options.map((v) => v?.reasoningEffort).filter((v) => levels.has(v)))]
  return {
    id,
    label,
    vision,
    efforts: efforts.length ? efforts : ['default'],
    recommended: entry.isDefault === true,
  }
}

// Ignore everything after the header, including echoed prompts and generated text.
export function reportedModel(log) {
  if (typeof log !== 'string') return
  const lines = stripVTControlCharacters(log.slice(0, 4096))
    .split(/\r?\n/)
    .map((line) => line.trim())
  const header = lines.findIndex((line) => /^OpenAI Codex v\d/.test(line))
  if (header < 0 || header > 10 || lines[header + 1] !== '--------') return
  if (lines.slice(0, header).some((line) => /^(?:user|codex|assistant|--------|model:.*)$/.test(line))) return
  const end = lines.indexOf('--------', header + 2)
  if (end < 0) return
  const models = lines.slice(header + 2, end).filter((line) => line.startsWith('model:'))
  if (models.length !== 1) return
  const id = models[0].slice('model:'.length).trim()
  if (modelId.test(id)) return id
}

// Only query the current account and the model catalog. Discard account
// identifiers locally, and never start a thread or request a token refresh.
export async function subscriptionCatalog(bin, cwd, signal) {
  const aborted = '已取消检测。'
  const failure = '无法获取 ChatGPT 模型列表，请检查本机登录和网络后重试。'
  if (signal?.aborted) throw Error(aborted)
  if (!isAbsolute(bin)) throw Error(failure)
  const args = [
    'app-server',
    '--stdio',
    '-c',
    'model_provider="openai"',
    '-c',
    'chatgpt_base_url="https://chatgpt.com/backend-api"',
    '-c',
    'approval_policy="never"',
  ]
  for (const feature of [
    'apps',
    'plugins',
    'hooks',
    'shell_tool',
    'unified_exec',
    'computer_use',
    'multi_agent',
  ])
    args.push('--disable', feature)
  const env = {}
  for (const key of [
    'HOME',
    'CODEX_HOME',
    'LANG',
    'PATH',
    'USER',
    'LOGNAME',
    'TMPDIR',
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
  ]) {
    if (process.env[key]) env[key] = process.env[key]
  }
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, env, shell: false, stdio: ['pipe', 'pipe', 'ignore'] })
    let closed = false,
      id = 0,
      buffer = '',
      bytes = 0,
      plan
    const models = new Map(),
      cursors = new Set()
    const timeout = setTimeout(() => finish('获取模型列表超时，请稍后重试。'), 20000)
    const abort = () => finish(aborted)
    function finish(problem) {
      if (closed) return
      closed = true
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
      child.stdin.end()
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        child.kill()
        const force = setTimeout(() => child.kill('SIGKILL'), 1000)
        force.unref()
        child.once('close', () => clearTimeout(force))
      }
      if (problem) reject(Error(problem))
      else resolve({ plan, models: [...models.values()] })
    }
    const send = (method, params, notify = false) => {
      child.stdin.write(JSON.stringify({ method, params, ...(notify ? {} : { id: ++id }) }) + '\n')
    }
    function list(cursor) {
      send('model/list', { modelProvider: 'openai', includeHidden: false, limit: 50, cursor })
    }
    function reply(response) {
      if (response?.method || response?.id !== id) return
      const result = response.result
      if (response.error || !result) return finish(failure)
      if (id === 1) {
        send('initialized', {}, true)
        send('account/read', { refreshToken: false })
      } else if (id === 2) {
        const account = result.account
        if (account?.type !== 'chatgpt') return finish('请在本机 Codex 用 ChatGPT 账号登录后重试。')
        const type = account.planType
        plan = typeof type === 'string' && Object.hasOwn(labels, type) ? labels[type] : '未知套餐'
        list()
      } else {
        if (!Array.isArray(result.data) || result.data.length > 200) return finish(failure)
        for (const entry of result.data) {
          const model = modelFrom(entry)
          if (model && !models.has(model.id)) models.set(model.id, model)
        }
        const cursor = result.nextCursor
        if (cursor == null) return finish(models.size ? undefined : failure)
        if (
          typeof cursor !== 'string' ||
          !cursor ||
          cursor.length > 4096 ||
          cursors.has(cursor) ||
          cursors.size >= 9
        )
          return finish(failure)
        cursors.add(cursor)
        list(cursor)
      }
    }
    signal?.addEventListener('abort', abort, { once: true })
    child.once('close', () => finish(failure))
    child.once('error', () => finish(failure))
    child.stdin.on('error', () => finish(failure))
    child.stdout.on('error', () => finish(failure))
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      if (closed) return
      bytes += Buffer.byteLength(chunk)
      if (bytes > 2 * 1024 * 1024) return finish(failure)
      const lines = (buffer + chunk).split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        if (closed) return
        if (!line.trim()) continue
        try {
          reply(JSON.parse(line))
        } catch {
          return finish(failure)
        }
      }
    })
    send('initialize', {
      clientInfo: { name: 'design_lens', title: 'Design Lens', version: '0.3.0' },
      capabilities: { experimentalApi: false },
    })
  })
}
