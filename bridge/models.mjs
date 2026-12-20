// Shared by the preferences editor, the request validator and the read-only report view.
export const providers = {
  codex: 'ChatGPT 订阅',
  openai: 'OpenAI API',
  gemini: 'Google Gemini API',
  deepseek: 'DeepSeek API',
  custom: '自定义 API',
}
export const effortNames = {
  default: '模型默认',
  none: '关闭',
  minimal: '极低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '很高',
  max: '最高',
  ultra: '超高',
  persistent: '持续思考',
}
export const modelId = (id) =>
  typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:/@+-]{0,159}$/.test(id) && !id.includes('..')
export function endpoint(value) {
  if (
    typeof value !== 'string' ||
    !/^https?:\/\/[^/]/i.test(value) ||
    value.length > 512 ||
    /[\x00-\x1f\x7f?#\\\s]/.test(value)
  )
    throw Error('请填写不含密钥和查询参数的完整服务地址。')
  let url
  try {
    url = new URL(value)
  } catch {
    throw Error('请填写完整的 API 地址，包含 https:// 和版本路径。')
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    !url.hostname ||
    url.hostname.endsWith('.') ||
    url.pathname.includes('%')
  ) {
    throw Error('请用 HTTPS 服务地址，只有本机地址可以用 HTTP。密钥请单独填写。')
  }
  if (/\/(chat\/completions|responses|models)\/*$/.test(url.pathname))
    throw Error('地址只填到版本路径，如 /v1，去掉末尾的接口名称。')
  return url.href.replace(/\/+$/, '')
}
export function connection(value) {
  const { provider, baseUrl, anonymous, manual } = value || {}
  if (typeof provider !== 'string' || !Object.hasOwn(providers, provider)) throw Error('请选择服务商。')
  if (provider !== 'custom') {
    if (baseUrl || anonymous || manual) throw Error('只有自定义服务可以指定地址。')
    return { provider }
  }
  const url = endpoint(baseUrl)
  if (anonymous && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname))
    throw Error('免密连接仅限本机。')
  if (manual && !modelId(manual)) throw Error('请检查手动填写的模型名称。')
  return {
    provider,
    baseUrl: url,
    ...(anonymous === true ? { anonymous: true } : {}),
    ...(manual ? { manual } : {}),
  }
}
export function catalogOf(source, data) {
  const route = connection(source)
  const seen = new Set()
  const models = []
  for (const m of data?.models || []) {
    if (!modelId(m?.id) || seen.has(m.id)) continue
    seen.add(m.id)
    const levels = Array.isArray(m.efforts)
      ? [...new Set(m.efforts.filter((e) => typeof e === 'string' && Object.hasOwn(effortNames, e)))]
      : []
    models.push({
      id: m.id,
      label: typeof m.label === 'string' ? m.label.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 96) || m.id : m.id,
      vision: typeof m.vision === 'boolean' ? m.vision : null,
      efforts: levels.length ? levels : ['default'],
      recommended: !!m.recommended,
    })
  }
  if (!models.length) throw Error('服务没有返回可用模型，请核对访问权限。')
  const plan = route.provider === 'codex' && typeof data.plan === 'string' ? data.plan.slice(0, 50) : ''
  return {
    ...route,
    plan,
    models: models.sort((a, b) => Number(b.vision === true) - Number(a.vision === true)).slice(0, 1200),
  }
}
export function choiceOf(catalog, mode, id, preferred) {
  const models = catalog.models
  const m = id
    ? models.find((m) => m.id === id)
    : (mode === 'quick' &&
        models.find((m) => m.vision && /^(gpt-6-luna|gpt-[\d.]+-mini|gemini-[\d.]+-flash)$/.test(m.id))) ||
      models.find((m) => m.vision && m.recommended) ||
      models.find((m) => m.vision)
  if (!m || m.vision === false) return undefined
  const effort = [
    preferred,
    catalog.provider === 'custom' ? 'default' : undefined,
    mode === 'quick' ? 'low' : 'high',
    'medium',
    'default',
    ...m.efforts,
  ].find((e) => e && m.efforts.includes(e))
  return { provider: catalog.provider, model: m.id, effort }
}
export function engineOf(value) {
  const { provider, model, effort, actualModel } = value || {}
  if (
    typeof provider !== 'string' ||
    !Object.hasOwn(providers, provider) ||
    !modelId(model) ||
    typeof effort !== 'string' ||
    !Object.hasOwn(effortNames, effort)
  )
    throw Error('请在大模型设置中确认模型和思考强度。')
  return { provider, model, effort, ...(modelId(actualModel) ? { actualModel } : {}) }
}
export function verifySelection(catalog, choice) {
  const engine = engineOf(choice)
  const m = catalog.models.find((m) => m.id === engine.model)
  if (!m || engine.provider !== catalog.provider) throw Error('所选模型已不在列表中，请在设置里重新检测。')
  if (m.vision === false) throw Error('所选模型只能处理文字，请选择支持图片的模型。')
  if (m.vision === null && choice.confirmVision !== true)
    throw Error('此模型未标明看图能力，请先在设置中确认。')
  if (!m.efforts.includes(engine.effort)) throw Error('当前模型不支持所选的思考强度，请重新选择。')
  return {
    ...connection(catalog),
    model: engine.model,
    effort: engine.effort,
    ...(m.vision === null ? { confirmVision: true } : {}),
  }
}
export function describeEngine(info) {
  const e = engineOf(info)
  const chosen =
    e.actualModel && e.actualModel !== e.model ? e.actualModel + '（选择了 ' + e.model + '）' : e.model
  return [providers[e.provider], chosen, '思考强度 ' + effortNames[e.effort]].join(' · ')
}
