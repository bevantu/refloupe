import { spawn } from 'node:child_process'
import { access, readFile, writeFile, rm, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { EXTENSION_ID } from './identity.mjs'
import { brief, roles, schema, compileReport, validMeasures } from './contract.mjs'

const candidates = [
  '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
  '/Applications/Codex.app/Contents/Resources/codex',
  '/opt/homebrew/bin/codex',
  '/usr/local/bin/codex',
]
const maxBytes = 24 * 1024 * 1024
export function validate(x) {
  if (!x || !['analyze', 'status'].includes(x.type)) throw Error('请求无效。')
  if (x.type === 'status') return { type: 'status' }
  const { images, mode, lens, project, note, palette, combine, measures } = x
  if (
    !['quick', 'deep'].includes(mode) ||
    !Object.hasOwn(roles, lens) ||
    typeof lens !== 'string' ||
    typeof project !== 'string' ||
    project.length > 1600 ||
    typeof note !== 'string' ||
    note.length > 1800 ||
    !Array.isArray(palette) ||
    palette.length > 36 ||
    palette.some((c) => typeof c !== 'string' || !/^#[\da-f]{6}$/i.test(c)) ||
    !Array.isArray(images) ||
    images.length < 1 ||
    images.length > 6 ||
    (measures !== undefined && (!validMeasures(measures, images.length) || mode !== 'deep')) ||
    images.some(
      (img) =>
        typeof img !== 'string' ||
        img.length > 7 * 1024 * 1024 ||
        !img.startsWith('/9j/') ||
        !/^[a-zA-Z0-9+/]+={0,2}$/.test(img),
    )
  ) {
    throw Error('图片或分析选项无效，请减少图片数量后重试。')
  }
  return {
    type: 'analyze',
    images,
    params: {
      mode,
      lens,
      project: project.trim(),
      note,
      palette,
      measures,
      amount: images.length,
      combine: combine === true,
    },
  }
}
const stop = (child) => {
  if (child && child.exitCode === null) child.kill('SIGKILL')
}
function run(bin, args, cwd, input = '', timeout = 9000, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Error('已取消分析。'))
    const env = {}
    for (const k of [
      'PATH',
      'HOME',
      'LANG',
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
      'CODEX_HOME',
      'SSL_CERT_FILE',
      'NODE_EXTRA_CA_CERTS',
    ])
      if (process.env[k]) env[k] = process.env[k]
    const child = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], shell: false })
    const abort = () => stop(child)
    signal?.addEventListener('abort', abort, { once: true })
    let output = '',
      timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      stop(child)
    }, timeout)
    const collect = (data) => {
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
      else resolve({ code, output })
    })
  })
}
async function findCodex(cwd, signal) {
  const custom = process.env.DESIGN_LENS_CODEX
  let found = false
  for (const bin of custom ? [custom] : candidates) {
    if (!isAbsolute(bin)) continue
    try {
      await access(bin, 1)
    } catch {
      continue
    }
    found = true
    const status = await run(bin, ['login', 'status'], cwd, '', 8000, signal)
    if (status.code !== 0 || !/logged in using chatgpt/i.test(status.output)) continue
    const help = await run(bin, ['exec', '--help'], cwd, '', 8000, signal)
    if (
      !['--output-schema', '--no-subagents', '--ignore-user-config', '--ephemeral'].every((s) =>
        help.output.includes(s),
      )
    )
      continue
    return bin
  }
  throw Error(
    found
      ? '请打开新版 Codex 并用 ChatGPT 登录，然后重新检测。'
      : '未找到 Codex，请安装新版 ChatGPT 或 Codex。',
  )
}
export async function processRequest(data, signal) {
  const request = validate(data)
  const cwd = await mkdtemp(join(tmpdir(), 'design-lens-'))
  try {
    const bin = await findCodex(cwd, signal)
    if (request.type === 'status') return { ok: true, provider: 'ChatGPT · Codex', languageVersion: 2 }
    const { params, images } = request
    const output = join(cwd, 'result.json'),
      spec = join(cwd, 'schema.json')
    await writeFile(spec, JSON.stringify(schema), { mode: 0o600 })
    const args = [
      'exec',
      '--sandbox',
      'read-only',
      '--ephemeral',
      '--no-subagents',
      '--ignore-user-config',
      '--skip-git-repo-check',
      '--color',
      'never',
      '-c',
      'web_search="disabled"',
      '-c',
      'approval_policy="never"',
      '-c',
      'model_reasoning_effort="' + (params.mode === 'deep' ? 'medium' : 'low') + '"',
      '--output-schema',
      spec,
      '--output-last-message',
      output,
    ]
    for (const feature of [
      'shell_tool',
      'unified_exec',
      'apps',
      'plugins',
      'computer_use',
      'hooks',
      'multi_agent',
    ])
      args.push('--disable', feature)
    for (const [i, image] of images.entries()) {
      const path = join(cwd, 'view-' + (i + 1) + '.jpg')
      await writeFile(path, Buffer.from(image, 'base64'), { mode: 0o600 })
      args.push('--image', path)
    }
    args.push('-')
    const result = await run(bin, args, cwd, brief(params), params.mode === 'deep' ? 480000 : 270000, signal)
    if (result.code !== 0) {
      if (/usage limit|rate limit|quota|429 |credits exhausted/i.test(result.output))
        throw Error('当前账号的用量受限，请在 ChatGPT 查看额度后再试。')
      if (/unauthorized|authenticat|401 /i.test(result.output))
        throw Error('登录已失效，请在 Codex 中重新登录。')
      if (/network|connect|timed out|disconnect|dns error|sending request/i.test(result.output))
        throw Error('无法连接 Codex，请检查电脑网络后重试。')
      throw Error('Codex 未能完成这次分析，请检查版本、模型权限和网络后重试。')
    }
    let report
    try {
      report = JSON.parse(await readFile(output, 'utf8'))
    } catch {}
    return { ok: true, report: compileReport(report, params) }
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
export function frame(value) {
  const data = Buffer.from(JSON.stringify(value))
  if (data.length >= 1024 * 1024) throw Error('报告过长，请改用快速模式。')
  const size = Buffer.alloc(4)
  size.writeUInt32LE(data.length)
  return Buffer.concat([size, data])
}
async function main() {
  if (process.argv[2] !== `chrome-extension://${EXTENSION_ID}/`) {
    process.exitCode = 1
    return
  }
  const controller = new AbortController()
  let started = false
  process.once('SIGTERM', () => controller.abort())
  process.stdin.on('end', () => controller.abort())
  process.stdout.on('error', () => controller.abort())
  let header = Buffer.alloc(0),
    length = 0,
    offset = 0,
    data
  for await (let chunk of process.stdin) {
    if (started) break
    if (!length) {
      const need = 4 - header.length
      header = Buffer.concat([header, chunk.subarray(0, need)])
      chunk = chunk.subarray(need)
      if (header.length < 4) continue
      length = header.readUInt32LE(0)
      if (length < 2 || length > maxBytes) {
        process.stdout.write(frame({ ok: false, error: '请求过大，请减少图片数量。' }))
        break
      }
      data = Buffer.alloc(length)
    }
    offset += chunk.copy(data, offset)
    if (offset === length) {
      started = true
      try {
        const reply = await processRequest(JSON.parse(data.toString('utf8')), controller.signal)
        process.stdout.write(frame(reply))
      } catch (e) {
        process.stdout.write(
          frame({
            ok: false,
            error: /[\u4e00-\u9fff]/.test(e.message) && !e.code ? e.message : '无法处理请求，请检查本机连接。',
          }),
        )
      }
      break
    }
  }
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
