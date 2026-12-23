import { spawn } from 'node:child_process'
import { access, readFile, writeFile, rm, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { EXTENSION_ID } from './identity.mjs'
import {
  adaptBrief,
  adaptSchema,
  brief,
  compareBrief,
  compareSchema,
  compileAdaptation,
  compileComparison,
  compileReport,
  roles,
  schema,
  validMeasures,
} from './contract.mjs'

import { connection, catalogOf, engineOf, verifySelection } from './models.mjs'
import { apiCatalog, apiAnalyze, customModel } from './api.mjs'
import { loadKey, saveKey, removeKey, validApiKey } from './credentials.mjs'
import { subscriptionCatalog, reportedModel } from './subscription.mjs'

const candidates = [
  '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
  '/Applications/Codex.app/Contents/Resources/codex',
  '/opt/homebrew/bin/codex',
  '/usr/local/bin/codex',
]
const maxBytes = 24 * 1024 * 1024
const validImage = (img) =>
  typeof img === 'string' &&
  img.length <= 7 * 1024 * 1024 &&
  img.startsWith('/9j/') &&
  /^[a-zA-Z0-9+/]+={0,2}$/.test(img)
const shortText = (v, max = 4000) => typeof v === 'string' && v.length <= max
function validContext(ctx, requireUiPrompt = false) {
  if (!ctx || typeof ctx !== 'object' || Array.isArray(ctx)) return false
  let encoded = ''
  try {
    encoded = JSON.stringify(ctx)
  } catch {
    return false
  }
  if (encoded.length > 24000) return false
  if (!shortText(ctx.summary, 2000) || !shortText(ctx.looksLike, 500)) return false
  if (requireUiPrompt && !shortText(ctx.uiPrompt, 6000)) return false
  if (ctx.uiPrompt !== undefined && !shortText(ctx.uiPrompt, 6000)) return false
  if (ctx.project !== undefined && !shortText(ctx.project, 1600)) return false
  if (
    ctx.moods !== undefined &&
    (!Array.isArray(ctx.moods) || ctx.moods.length > 12 || !ctx.moods.every((m) => shortText(m, 60)))
  )
    return false
  if (
    !Array.isArray(ctx.techniques) ||
    ctx.techniques.length < 1 ||
    ctx.techniques.length > 10 ||
    ctx.techniques.some((t) => !t || !shortText(t.term, 200) || !shortText(t.meaning, 2000))
  )
    return false
  if (
    ctx.avoid !== undefined &&
    (!Array.isArray(ctx.avoid) || ctx.avoid.length > 12 || !ctx.avoid.every((s) => shortText(s, 1000)))
  )
    return false
  if (
    ctx.details !== undefined &&
    (!ctx.details ||
      typeof ctx.details !== 'object' ||
      Array.isArray(ctx.details) ||
      Object.values(ctx.details).some((v) => !shortText(v, 4000)))
  )
    return false
  return true
}
export function validate(x) {
  if (!x || !['analyze', 'adapt', 'compare', 'status', 'connect', 'forget'].includes(x.type))
    throw Error('请求无效。')
  if (x.type === 'status') return { type: 'status' }
  if (x.type === 'connect' || x.type === 'forget') {
    const route = connection(x.route)
    if (
      x.key !== undefined &&
      (!validApiKey(x.key) || route.provider === 'codex' || route.anonymous || x.type !== 'connect')
    )
      throw Error('请检查 API 密钥，不要包含空格或换行。')
    return { type: x.type, route, key: x.key }
  }
  if (x.route !== undefined) {
    connection(x.route)
    engineOf(x.route)
  }
  if (x.key !== undefined) throw Error('请通过大模型设置保存密钥。')
  if (x.type === 'adapt') {
    if (
      x.images !== undefined ||
      typeof x.project !== 'string' ||
      !x.project.trim() ||
      x.project.length > 1600 ||
      !validContext(x.context, true)
    )
      throw Error('项目适配请求无效。')
    return { type: 'adapt', route: x.route, project: x.project.trim(), context: x.context }
  }
  if (x.type === 'compare') {
    const project = x.project === undefined ? '' : x.project
    if (
      typeof project !== 'string' ||
      project.length > 1600 ||
      !Array.isArray(x.images) ||
      x.images.length !== 2 ||
      x.images.some((img) => !validImage(img)) ||
      !validContext(x.context, false)
    )
      throw Error('对照请求或图片无效。')
    return { type: 'compare', route: x.route, images: x.images, project: project.trim(), context: x.context }
  }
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
    images.some((img) => !validImage(img))
  ) {
    throw Error('图片或分析选项无效，请减少图片数量后重试。')
  }
  return {
    type: 'analyze',
    route: x.route,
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
async function invokeModel({
  bin,
  cwd,
  selection,
  key,
  images,
  prompt,
  schema: outputSchema,
  timeout,
  signal,
}) {
  if (!bin) {
    return apiAnalyze({
      ...selection,
      key,
      images,
      prompt,
      schema: outputSchema,
      signal,
    })
  }
  const output = join(cwd, 'result.json'),
    spec = join(cwd, 'schema.json')
  await writeFile(spec, JSON.stringify(outputSchema), { mode: 0o600 })
  const args = [
    'exec',
    '--sandbox',
    'read-only',
    '--ephemeral',
    '--no-subagents',
    '--ignore-user-config',
    '--model',
    selection.model,
    '--skip-git-repo-check',
    '--color',
    'never',
    '-c',
    'web_search="disabled"',
    '-c',
    'approval_policy="never"',
    ...(selection.effort === 'default' ? [] : ['-c', 'model_reasoning_effort="' + selection.effort + '"']),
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
  const result = await run(bin, args, cwd, prompt, timeout, signal)
  if (result.code !== 0) {
    if (/usage limit|rate limit|quota|429 |credits exhausted/i.test(result.output))
      throw Error('当前账号的用量受限，请在 ChatGPT 查看额度后再试。')
    if (/unauthorized|authenticat|401 /i.test(result.output)) throw Error('登录已失效，请在 Codex 中重新登录。')
    if (/network|connect|timed out|disconnect|dns error|sending request/i.test(result.output))
      throw Error('无法连接 Codex，请检查电脑网络后重试。')
    throw Error('Codex 未能完成这次分析，请检查版本、模型权限和网络后重试。')
  }
  let raw
  try {
    raw = JSON.parse(await readFile(output, 'utf8'))
  } catch {}
  return { raw, actualModel: reportedModel(result.header) }
}
// No keys, URLs, user identities or account metadata belong in a report.
function completeRequest(raw, params, route, actualModel) {
  const report = compileReport(raw, { ...params, precise: !!params.measures?.length })
  const engine = engineOf({ ...route, actualModel })
  return { ok: true, report, engine }
}
export async function processRequest(data, signal) {
  const request = validate(data)
  if (request.type === 'status') return { ok: true, languageVersion: 3, settingsVersion: 1 }
  const route = connection(request.route)
  const { provider, baseUrl = '' } = route
  if (request.type === 'forget') {
    if (provider !== 'codex' && !route.anonymous) await removeKey(provider, baseUrl)
    return { ok: true }
  }
  const cwd = await mkdtemp(join(tmpdir(), 'design-lens-'))
  try {
    const bin = provider === 'codex' ? await findCodex(cwd, signal) : null
    const key = bin || route.anonymous ? '' : request.key || (await loadKey(provider, baseUrl))
    if (!bin && !route.anonymous && !key) throw Error('尚未保存此服务的 API 密钥，请先在大模型设置中填写。')
    const details = bin
      ? await subscriptionCatalog(bin, cwd, signal)
      : {
          models: route.manual ? [customModel(route.manual)] : await apiCatalog({ ...route, key, signal }),
        }
    const catalog = catalogOf(route, details)
    if (request.type === 'connect') {
      if (request.key) await saveKey(provider, baseUrl, request.key)
      return { ok: true, catalog }
    }
    const selection = verifySelection(catalog, request.route)
    if (request.type === 'adapt') {
      const { raw, actualModel } = await invokeModel({
        bin,
        cwd,
        selection,
        key,
        images: [],
        prompt: adaptBrief({ project: request.project, context: request.context }),
        schema: adaptSchema,
        timeout: 120000,
        signal,
      })
      return {
        ok: true,
        adaptation: compileAdaptation(raw),
        engine: engineOf({ ...selection, actualModel }),
      }
    }
    if (request.type === 'compare') {
      const { raw, actualModel } = await invokeModel({
        bin,
        cwd,
        selection,
        key,
        images: request.images,
        prompt: compareBrief({ context: request.context, project: request.project }),
        schema: compareSchema,
        timeout: 240000,
        signal,
      })
      return {
        ok: true,
        comparison: compileComparison(raw),
        engine: engineOf({ ...selection, actualModel }),
      }
    }
    const { params, images } = request
    const { raw, actualModel } = await invokeModel({
      bin,
      cwd,
      selection,
      key,
      images,
      prompt: brief(params),
      schema,
      timeout: params.mode === 'deep' ? 480000 : 270000,
      signal,
    })
    return completeRequest(raw, params, selection, actualModel)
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
