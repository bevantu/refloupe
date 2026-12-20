// The native process is the only API client. Keys never go in a URL, prompt, or returned diagnostic.
import { connection, modelId, effortNames } from './models.mjs'

const official = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  deepseek: 'https://api.deepseek.com',
}
const standard = ['low', 'medium', 'high']
const extended = [...standard, 'xhigh']
const maximum = [...extended, 'max']
const level = (x) =>
  typeof x === 'string' && Object.hasOwn(effortNames, x) && !['persistent', 'ultra'].includes(x)

// Only infer abilities for known families when the provider omits capability metadata.
// https://developers.openai.com/api/docs/guides/reasoning
function openaiEfforts(id) {
  if (/^gpt-6(?:\.\d+)?-astra$|^gpt-6\.\d+-sol$/.test(id)) return maximum
  if (/^gpt-(6-sol|6(?:\.\d+)?-(terra|luna)|5\.6-luna)$/.test(id)) return ['none', ...maximum]
  if (/^gpt-5\.[245](-mini|-nano)?$/.test(id)) return ['none', ...extended]
  if (/^gpt-5\.[245]-pro$/.test(id)) return ['medium', 'high', 'xhigh']
  if (id === 'gpt-5-pro') return ['high']
  if (id === 'gpt-5.1') return ['none', ...standard]
  if (/^gpt-5(-mini|-nano)?$/.test(id)) return ['minimal', ...standard]
  if (/^o(1|3|4-mini)$/.test(id)) return standard
  if (/^gpt-5\.[1-5]-codex/.test(id)) return extended
  if (/^gpt-4(o(-mini)?|\.1(-mini|-nano)?)$/.test(id)) return ['default']
}

// https://aistudio.google.com/docs/thinking
function geminiEfforts(id) {
  if (/^gemini-4-(hydrogen|neon)/.test(id)) return extended
  if (/^gemini-helium/.test(id)) return ['minimal', ...extended]
  if (/^gemini-(4-(argon|carbon)|3\.8-flash|3\.1-pro)/.test(id)) return standard
  if (/^gemini-3(-flash|\.[156]-flash)/.test(id)) return ['minimal', ...standard]
  if (/^gemini-3-pro/.test(id)) return ['low', 'high']
  if (/^gemini-2\.5-(flash|pro)/.test(id)) return id.includes('flash') ? ['none', ...standard] : standard
  if (/^gemini-(2\.0|1\.5|flash-latest|flash-lite-latest|pro-latest)/.test(id)) return ['default']
}

// DeepSeek returns per-model modalities and supported efforts. Some OpenAI-compatible
// hosts supply similar fields, others supply only IDs, which cannot prove image support.
function modelInfo(provider, m) {
  const gemini = provider === 'gemini'
  if (gemini && typeof m?.name !== 'string') return
  const id = gemini ? m.name.replace(/^models\//, '') : m?.id
  if (!modelId(id) || (gemini && id.includes('/'))) return
  const family = id.toLowerCase().replace(/-\d{4}-\d\d-\d\d$/, '')
  const label = (gemini ? m.displayName : m.name) || id
  const inputs = m.input_modalities ?? m.inputModalities ?? m.architecture?.input_modalities
  const outputs = m.output_modalities ?? m.outputModalities ?? m.architecture?.output_modalities
  let vision = null
  let efforts
  if (provider === 'openai') {
    efforts = openaiEfforts(family)
    if (efforts) vision = true
    else if (
      !/^(?:gpt-[56]|o[134])/.test(family) ||
      /audio|realtime|transcrib|tts|search|chat-latest|image|deep-research|o[13]-mini/.test(family)
    )
      vision = false
  } else if (gemini) {
    efforts = geminiEfforts(family)
    if (efforts) vision = true
    if (/(?:image|embedding|audio|tts|live|banana|imagen|lyria|veo)/.test(family)) vision = false
  } else if (provider === 'deepseek') {
    // https://api-docs.deepseek.com/guides/vision/
    if (/^deepseek-(flash|v4-flash(-vision-exp)?)$/.test(family)) {
      vision = true
      efforts = ['none', 'low', 'high', 'max']
    } else if (/^deepseek-(v4-pro|chat|reasoner)$/.test(family)) vision = false
  } else {
    efforts = ['default', ...standard]
  }
  if (Array.isArray(inputs)) vision = inputs.includes('image')
  if (Array.isArray(outputs) && !outputs.includes('text')) vision = false
  if (
    gemini &&
    Array.isArray(m.supportedGenerationMethods) &&
    !m.supportedGenerationMethods.includes('generateContent')
  )
    vision = false
  const levels = m.effort?.supported_levels ?? m.supported_reasoning_efforts
  if (Array.isArray(levels) && levels.some(level)) {
    efforts = [...new Set([...(provider === 'deepseek' ? ['none'] : []), ...levels.filter(level)])]
  }
  const recommended = ['gpt-6.3-astra', 'gemini-4-carbon', 'deepseek-flash'].includes(id)
  return {
    id,
    label: typeof label === 'string' ? label : id,
    vision,
    efforts: efforts ?? ['default'],
    recommended,
  }
}

function client({ provider, baseUrl, key = '', anonymous = false, signal, fetcher = fetch }) {
  const route = connection({ provider, baseUrl, anonymous })
  const base = route.baseUrl || official[provider]
  if (!base) throw Error('请选择 API 服务商。')
  if (typeof key !== 'string' || (!key && !route.anonymous) || key.length > 1800 || /[^\x21-\x7e]/.test(key))
    throw Error('请检查 API 密钥。')
  if (anonymous && key) throw Error('免密连接无需填写 API 密钥。')
  const headers = { accept: 'application/json' }
  if (key) {
    if (provider === 'gemini') headers['x-goog-api-key'] = key
    else headers.authorization = 'Bearer ' + key
  }
  return async (path, payload) => {
    const timer = AbortSignal.timeout(payload ? 480000 : 20000)
    const combined = signal ? AbortSignal.any([signal, timer]) : timer
    const options = {
      signal: combined,
      headers: { ...headers },
      redirect: 'error',
      method: payload ? 'POST' : 'GET',
    }
    if (payload) {
      options.headers['content-type'] = 'application/json'
      options.body = JSON.stringify(payload)
    }
    let response
    let data
    try {
      combined.throwIfAborted()
      response = await fetcher(base + '/' + path, options)
      if (response.ok && !response.redirected) {
        const parts = []
        let size = 0
        for await (const chunk of response.body) {
          size += chunk.length
          if (size > 4 * 1024 * 1024) throw Error()
          parts.push(chunk)
        }
        data = JSON.parse(Buffer.concat(parts).toString('utf8'))
      } else await response.body?.cancel()
    } catch {
      if (signal?.aborted) throw Error('已停止分析。')
      if (timer.aborted) throw Error('API 响应超时，请检查网络或降低思考强度。')
      if (response) throw Error('API 返回内容过长或格式无效，请核对服务地址。')
      throw Error('无法连接 API，请检查网络与服务地址。不支持地址跳转。')
    }
    if (!response.ok || response.redirected) {
      const s = response.status
      if (s === 401 || s === 403) throw Error('API 密钥无效或没有访问权限，请检查密钥和模型权限。')
      if (s === 402 || s === 429) throw Error('API 额度不足或请求频繁，请查看服务商的额度与用量。')
      if (s === 404)
        throw Error(
          payload
            ? '找不到模型或分析接口，请核对设置。'
            : '找不到模型列表，请检查服务地址或手动填写自定义模型。',
        )
      if (s === 413) throw Error('图片总量超过 API 限制，请减少画面后重试。')
      if (s === 400 || s === 422)
        throw Error(
          payload ? 'API 拒绝请求，请核对模型的看图能力和思考强度。' : 'API 拒绝检测，请核对密钥和服务地址。',
        )
      throw Error('API 请求未成功，请核对服务地址或稍后再试。')
    }
    // A proxy can echo the credential even on successful responses.
    if (
      !data ||
      typeof data !== 'object' ||
      data.error ||
      (key.length >= 8 && JSON.stringify(data).includes(JSON.stringify(key).slice(1, -1)))
    )
      throw Error('API 返回内容异常，请检查服务配置。')
    return data
  }
}

export function customModel(id) {
  if (!modelId(id)) throw Error('请检查手动填写的模型名称。')
  return modelInfo('custom', { id })
}

export async function apiCatalog(options) {
  const get = client(options)
  const { provider } = options
  const models = []
  const gemini = provider === 'gemini'
  let token = ''
  for (let page = 0; page < 10; page++) {
    const path = gemini
      ? 'models?pageSize=1000' + (token ? '&pageToken=' + encodeURIComponent(token) : '')
      : 'models'
    const result = await get(path)
    const rows = gemini ? result.models : result.data
    if (!Array.isArray(rows)) throw Error('服务未返回正确的模型列表，请核对 API 地址。')
    for (const row of rows) {
      const info = modelInfo(provider, row)
      if (info) models.push(info)
    }
    token = gemini && result.nextPageToken
    if (!token) break
    if (typeof token !== 'string' || token.length > 4096 || page === 9) throw Error('模型列表分页异常。')
  }
  return models
}

const imageUrl = (image) => 'data:image/jpeg;base64,' + image
// Chat-compatible APIs without strict schema support still need the complete expected structure.
const withSchema = (prompt, schema) =>
  prompt + '\n只输出满足以下 JSON Schema 的 JSON 对象。\n' + JSON.stringify(schema)

function requestFor({ provider, model, effort = 'default', images, prompt, schema }) {
  if (!modelId(model) || !level(effort)) throw Error('模型名称或思考强度无效。')
  const chosen = effort !== 'default'
  if (provider === 'openai') {
    const strict = !/^gpt-5\.[245]-pro/.test(model)
    const content = [
      { type: 'input_text', text: strict ? prompt : withSchema(prompt, schema) },
      ...images.map((image) => ({ type: 'input_image', image_url: imageUrl(image), detail: 'high' })),
    ]
    return [
      'responses',
      {
        model,
        store: false,
        input: [{ role: 'user', content }],
        ...(strict
          ? { text: { format: { type: 'json_schema', name: 'design_analysis', strict: true, schema } } }
          : {}),
        ...(chosen ? { reasoning: { effort } } : {}),
      },
    ]
  }
  if (provider === 'gemini') {
    if (!/^[a-zA-Z0-9_.-]+$/.test(model)) throw Error('Gemini 模型名称无效。')
    const parts = [
      { text: prompt },
      ...images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })),
    ]
    const generationConfig = { responseMimeType: 'application/json', responseJsonSchema: schema }
    if (chosen) {
      if (/^gemini-2\.5-/.test(model)) {
        const budget = { none: 0, low: 1024, medium: 4096, high: 8192 }[effort]
        if (budget === undefined || (!budget && model.includes('-pro')))
          throw Error('Gemini 模型不支持此思考强度。')
        generationConfig.thinkingConfig = { thinkingBudget: budget }
      } else generationConfig.thinkingConfig = { thinkingLevel: effort.toUpperCase() }
    }
    return ['models/' + model + ':generateContent', { contents: [{ role: 'user', parts }], generationConfig }]
  }
  const content = [
    { type: 'text', text: withSchema(prompt, schema) },
    ...images.map((image) => ({ type: 'image_url', image_url: { url: imageUrl(image) } })),
  ]
  const body = { model, messages: [{ role: 'user', content }] }
  if (provider === 'deepseek') {
    body.response_format = { type: 'json_object' }
    if (chosen) body.thinking = { type: effort === 'none' ? 'disabled' : 'enabled' }
    if (chosen && effort !== 'none') body.reasoning_effort = effort
  } else if (chosen) body.reasoning_effort = effort
  return ['chat/completions', body]
}

export async function apiAnalyze(options) {
  const send = client(options)
  const { provider } = options
  const result = await send(...requestFor(options))
  let answer,
    actualModel = result.model
  if (provider === 'openai') {
    if (result.status && result.status !== 'completed') throw Error('分析未完成，请减少画面或降低思考强度。')
    answer = (Array.isArray(result.output) ? result.output : [])
      .filter((x) => x?.type === 'message')
      .flatMap((x) => x.content)
      .filter((x) => x?.type === 'output_text')
      .map((x) => x.text)
      .join('')
  } else if (provider === 'gemini') {
    const candidate = result.candidates?.[0]
    if (candidate?.finishReason && candidate.finishReason !== 'STOP')
      throw Error('Gemini 未完成报告，请检查画面或减少图片。')
    const parts = candidate?.content?.parts
    answer = (Array.isArray(parts) ? parts : [])
      .filter((p) => !p?.thought)
      .map((p) => p?.text)
      .join('')
    actualModel = result.modelVersion
  } else {
    const choice = result.choices?.[0]
    if (choice?.finish_reason && choice.finish_reason !== 'stop')
      throw Error('分析结果不完整，请检查图片或降低思考强度。')
    answer = choice?.message?.content
  }
  try {
    const text = answer.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, '$1')
    const raw = JSON.parse(text)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error()
    return { raw, ...(modelId(actualModel) ? { actualModel } : {}) }
  } catch {
    throw Error('模型没有返回可用的 JSON 报告，请检查模型是否支持图片和结构化输出。')
  }
}
