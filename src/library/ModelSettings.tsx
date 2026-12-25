import { useState } from 'react'
import {
  CheckCircle2,
  CircleHelp,
  Zap,
  Layers3,
  PlugZap,
  RefreshCw,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react'
import {
  choiceOf,
  effortNames,
  providers,
  type Provider,
  type Preferences,
  type Choice,
  type Catalog,
} from '../../bridge/models.mjs'
import { activeRoute, addService, connect, disconnect, persist } from '../shared/preferences.ts'
import { type Mode, readable } from '../shared/model.ts'
import { installer, isMac, isWindows, uninstaller } from '../shared/platform.ts'
import { External, Loader } from './common.tsx'

export type ModelProps = { prefs: Preferences; update: (next: Preferences) => void }
const names = Object.keys(providers) as Provider[]
const keyInfo = isWindows
  ? '密钥由当前 Windows 账户加密保存。'
  : isMac
    ? '密钥存入 Mac 钥匙串。'
    : '密钥保存在本机。'
const sites: Partial<Record<Provider, string>> = {
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
  deepseek: 'https://platform.deepseek.com/api_keys',
}
function ModelPicker({
  mode,
  prefs,
  change,
}: {
  mode: Mode
  prefs: Preferences
  change: (choice: Choice) => void
}) {
  const title = mode === 'quick' ? '快速分析' : '深度分析'
  const choice = prefs[mode],
    catalog = choice && prefs.catalogs[choice.provider]
  const model = catalog?.models.find((m) => m.id === choice?.model)
  const current = choice && model ? choice.provider + '|' + choice.model : ''
  const usable = activeRoute(prefs, mode)
  const available = Object.values(prefs.catalogs)
  return (
    <div className="pick-mode">
      <div className="mode-name">
        {mode === 'quick' ? <Zap /> : <Layers3 />}
        <strong>{title}</strong>
        {model && catalog && <span>{providers[catalog.provider]}</span>}
      </div>
      <div className="pick-inputs">
        <label>
          模型
          <select
            aria-label={title + '模型'}
            value={current}
            onChange={(e) => {
              const [provider, id] = e.target.value.split('|')
              const cat = prefs.catalogs[provider as Provider]
              if (!cat) return
              const next = choiceOf(cat, mode, id, choice?.effort)
              if (next) change(next)
            }}
          >
            <option value="" disabled>
              选择支持图片的模型
            </option>
            {available.map((cat) => (
              <optgroup label={providers[cat.provider]} key={cat.provider}>
                {cat.models.map((m) => (
                  <option key={m.id} disabled={m.vision === false} value={cat.provider + '|' + m.id}>
                    {m.label}
                    {m.label.toLowerCase().replace(/\s+/g, '-') !== m.id.toLowerCase() ? ' · ' + m.id : ''}
                    {m.vision === false
                      ? ' · 仅文字'
                      : m.vision === null
                        ? ' · 看图待确认'
                        : m.recommended
                          ? ' · 推荐'
                          : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          思考强度
          <select
            aria-label={title + '思考强度'}
            value={model?.efforts.includes(choice?.effort ?? '') ? choice?.effort : ''}
            disabled={!model || (model.efforts.length < 2 && model.efforts.includes(choice?.effort ?? ''))}
            onChange={(e) => {
              if (choice) change({ ...choice, effort: e.target.value })
            }}
          >
            {!model || !model.efforts.includes(choice?.effort ?? '') ? (
              <option value="" disabled>
                请选择
              </option>
            ) : null}
            {model?.efforts.map((e) => (
              <option key={e} value={e}>
                {effortNames[e]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {model?.vision === null && choice && (
        <label className="acknowledge">
          <input
            type="checkbox"
            checked={!!choice.confirmVision}
            onChange={(e) => change({ ...choice, confirmVision: e.target.checked })}
          />
          我已确认 {choice.model} 支持图片输入
        </label>
      )}
      {!usable && choice && model?.vision !== null && (
        <p className="invalid">此组合不可用，请重新选择模型或强度。</p>
      )}
      {model?.efforts.length === 1 && model.efforts[0] === 'default' && <p>此模型由服务商自动决定思考强度。</p>}
      {choice?.effort === 'persistent' && <p>持续思考可能超出本次分析的等待时间。</p>}
    </div>
  )
}

export function ModelSettings({
  prefs,
  update,
  busy,
  setBusy,
}: ModelProps & { busy: boolean; setBusy: (value: boolean) => void }) {
  const [provider, select] = useState<Provider>(
    prefs.quick?.provider || prefs.deep?.provider || Object.values(prefs.catalogs)[0]?.provider || 'codex',
  )
  const [problem, error] = useState(''),
    [hint, say] = useState(''),
    [key, typeKey] = useState(''),
    [reveal, show] = useState(false)
  const [address, setAddress] = useState(prefs.catalogs.custom?.baseUrl || ''),
    [manual, setManual] = useState(prefs.catalogs.custom?.manual || '')
  const [anonymous, setAnonymous] = useState(!!prefs.catalogs.custom?.anonymous)
  const [forget, confirmForget] = useState(false)
  const [tested, setTested] = useState(false)
  const saved = prefs.catalogs[provider]
  const custom = provider === 'custom',
    subscription = provider === 'codex'
  const local = custom && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(address)
  const same = saved && (!custom || saved.baseUrl === address.replace(/\/+$/, ''))
  const needKey = !subscription && !(local && anonymous)
  const current = Object.keys(prefs.catalogs).length
  const visible = saved?.models.filter((m) => m.vision === true).length || 0
  const unknown = saved?.models.filter((m) => m.vision === null).length || 0
  function clear() {
    error('')
    say('')
    confirmForget(false)
  }
  function choose(p: Provider) {
    clear()
    setTested(false)
    select(p)
    typeKey('')
    show(false)
    setAddress(prefs.catalogs.custom?.baseUrl || '')
    setManual(prefs.catalogs.custom?.manual || '')
    setAnonymous(!!prefs.catalogs.custom?.anonymous)
  }
  async function store(next: Preferences) {
    await persist(next)
    update(next)
  }
  async function change(mode: Mode, choice: Choice) {
    clear()
    try {
      await store({ ...prefs, [mode]: choice })
    } catch {
      error('设置未保存，请重试。')
    }
  }
  async function check() {
    clear()
    setBusy(true)
    setTested(false)
    try {
      const source = custom
        ? { provider, baseUrl: address.trim(), manual: manual.trim(), anonymous: local && anonymous }
        : { provider }
      if (key.trim().length > 1800) throw Error('密钥过长，请检查粘贴的内容。')
      const catalog = await connect(source, needKey ? key.trim() : undefined)
      const next = addService(prefs, catalog)
      await store(next)
      setTested(!catalog.manual)
      if (custom) setAddress(catalog.baseUrl || '')
      typeKey('')
      show(false)
      say(
        catalog.manual
          ? '已保存手填模型。请确认它支持图片，首次分析时再验证连接。'
          : !catalog.models.some((m) => m.vision !== false)
            ? '检测成功，但返回的模型均不支持图片。'
            : current && !saved
              ? '检测成功。请在下方选择新服务的模型。'
              : '检测成功，已更新模型列表。',
      )
    } catch (e) {
      error(readable(e))
    } finally {
      setBusy(false)
    }
  }
  async function remove(erase: boolean) {
    clear()
    setBusy(true)
    try {
      await store(await disconnect(prefs, provider, erase))
      typeKey('')
      show(false)
      say(
        erase
          ? '已移除这项连接和保存在本机的密钥。'
          : subscription
            ? '已断开插件连接，本机登录保持不变。'
            : saved?.anonymous
              ? '已断开本机服务。'
              : '已断开，密钥仍保存在本机。',
      )
    } catch (e) {
      error(readable(e))
    } finally {
      setBusy(false)
    }
  }
  function applyBoth(cat: Catalog) {
    const quick = choiceOf(cat, 'quick'),
      deep = choiceOf(cat, 'deep')
    if (!quick || !deep) return
    clear()
    void store({ ...prefs, quick, deep })
      .then(() => say('已将两种分析切换到' + providers[provider] + '。'))
      .catch(() => error('设置未保存，请重试。'))
  }
  return (
    <div className="model-settings">
      <fieldset disabled={busy}>
        <div className="connection-head">
          <label>
            服务商与连接方式
            <select
              aria-label="服务商与连接方式"
              value={provider}
              onChange={(e) => choose(e.target.value as Provider)}
            >
              {names.map((p) => (
                <option key={p} value={p}>
                  {providers[p]}
                  {prefs.catalogs[p] ? '　· 已添加' : ''}
                </option>
              ))}
            </select>
          </label>
          {subscription && (
            <button className="btn solid" onClick={check}>
              {busy ? <Loader /> : saved ? <RefreshCw /> : <PlugZap />}
              {saved ? '重新检测' : '连接 ChatGPT'}
            </button>
          )}
        </div>
        {custom && (
          <div className="custom-fields">
            <label>
              服务地址
              <input
                type="url"
                placeholder="https://example.com/v1"
                value={address}
                maxLength={512}
                onChange={(e) => {
                  clear()
                  typeKey('')
                  setAnonymous(false)
                  setAddress(e.target.value)
                }}
              />
            </label>
            <label>
              手动指定模型 <small>可选</small>
              <input
                value={manual}
                placeholder="仅在服务不提供模型列表时填写"
                maxLength={160}
                onChange={(e) => {
                  clear()
                  setManual(e.target.value)
                }}
              />
            </label>
            {local && (
              <label className="acknowledge">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => {
                    clear()
                    setAnonymous(e.target.checked)
                    typeKey('')
                  }}
                />
                本机服务不需要密钥
              </label>
            )}
            <p>
              使用兼容 OpenAI 的对话接口。请只填写可信地址。{manual.trim() ? '手填模型会跳过列表检测。' : ''}
            </p>
            {!needKey && (
              <button className="btn solid full local-link" onClick={check}>
                {busy ? <Loader /> : <PlugZap />}
                {manual.trim() ? '保存配置' : same ? '重新检测' : '连接本机服务'}
              </button>
            )}
          </div>
        )}
        {needKey && (
          <>
            <div className="connection-head">
              <label>
                API 密钥
                <span className="key-input">
                  <input
                    aria-label="API 密钥"
                    type={reveal ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={same && !saved?.anonymous ? '已保存，留空沿用原密钥' : '粘贴 API Key'}
                    value={key}
                    onChange={(e) => {
                      clear()
                      typeKey(e.target.value)
                    }}
                    maxLength={1801}
                  />
                  <button aria-label={reveal ? '隐藏密钥' : '显示密钥'} onClick={() => show(!reveal)}>
                    {reveal ? <EyeOff /> : <Eye />}
                  </button>
                </span>
              </label>
              <button className="btn solid" onClick={check}>
                {busy ? <Loader /> : <KeyRound />}
                {custom && manual.trim()
                  ? '保存配置'
                  : key.trim()
                    ? '验证并保存'
                    : same
                      ? '重新检测'
                      : '连接 API'}
              </button>
            </div>
            <div className="service-note">
              <span>{keyInfo}API 单独计费。</span>
              {sites[provider] && <External href={sites[provider]!}>获取密钥</External>}
            </div>
          </>
        )}
        {saved ? (
          <div className="service-status">
            <div>
              <span className={'dot-label' + (tested ? ' online' : '')}>
                {tested ? '检测通过' : saved.manual ? '手动配置' : subscription ? '上次检测' : '已保存'}
                {subscription ? ' · ChatGPT ' + (saved.plan || '') : ''}
              </span>
              <span>
                {visible} 个看图模型{unknown ? ' · ' + unknown + ' 个待确认' : ''}
                {saved.models.length > visible + unknown
                  ? ' · ' + (saved.models.length - visible - unknown) + ' 个仅文字'
                  : ''}
              </span>
            </div>
            <div>
              <button className="plain small" onClick={() => void remove(false)}>
                断开
              </button>
              {!subscription && !saved.anonymous && (
                <button
                  className="plain small"
                  onClick={() => {
                    clear()
                    confirmForget(true)
                  }}
                >
                  移除密钥
                </button>
              )}
            </div>
          </div>
        ) : (
          subscription && <p>使用本机 Codex 登录的 ChatGPT 账号及套餐额度。检测连接不会发送作品。</p>
        )}
        {saved?.baseUrl && <p className="service-host">已保存的服务　{saved.baseUrl}</p>}
        {forget && (
          <div className="confirm-key">
            同时从{isMac ? ' Mac 钥匙串' : '本机'}移除 {saved?.baseUrl || providers[provider]}{' '}
            的密钥？其他使用此连接的浏览器也需要重新填写。
            <div className="row-gap">
              <button className="btn small" onClick={() => confirmForget(false)}>
                取消
              </button>
              <button className="btn danger small" onClick={() => void remove(true)}>
                确认移除
              </button>
            </div>
          </div>
        )}
        {problem ? (
          <div className="msg error" role="alert">
            {problem}
          </div>
        ) : hint ? (
          <div role="status" className="msg success">
            <CheckCircle2 />
            {hint}
          </div>
        ) : null}
        {!!current && (
          <div className="model-choices">
            <div className="panel-title">
              <h3>分析偏好</h3>
              {saved && visible > 0 && [prefs.quick, prefs.deep].some((c) => c?.provider !== provider) && (
                <button className="plain small" onClick={() => applyBoth(saved)}>
                  两项均使用{providers[provider]}
                </button>
              )}
            </div>
            {(['quick', 'deep'] as const).map((mode) => (
              <ModelPicker key={mode} {...{ prefs, mode }} change={(choice) => void change(mode, choice)} />
            ))}
            <div className="preference-note">
              <ShieldCheck />
              选择后自动保存。服务不可用时会停止，不会改用其他账号。
            </div>
          </div>
        )}
        <details className="bridge-guide" open={!current || !!problem}>
          <summary>
            <CircleHelp />
            如何连接分析助手
          </summary>
          {installer ? (
            <>
              <p>
                安装 Node.js 22 或更新版本。解压{isWindows ? ' Windows ' : ' macOS '}
                安装包，打开 bridge 文件夹，双击<span>「{installer}」</span>。
                {subscription &&
                  (isWindows
                    ? '请在 Windows 本机的新版 Codex 中登录 ChatGPT。'
                    : '使用订阅时，还需在 Codex 登录 ChatGPT。')}
              </p>
              <p>
                卸载助手可运行同一文件夹里的<span>「{uninstaller}」</span>。收藏和密钥都会保留。
              </p>
              <External href="https://github.com/bevantu/refloupe/releases/latest">下载安装包</External>
            </>
          ) : (
            <p>分析助手目前支持 Windows 和 macOS。你也可以在作品页复制分析要求，附上图片发给自己的 AI。</p>
          )}
        </details>
      </fieldset>
    </div>
  )
}
