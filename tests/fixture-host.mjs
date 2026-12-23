// Stand-in for a disconnected or slow assistant. Only registered in a test profile.
import { frame, processRequest } from '../bridge/host.mjs'
import { readFile } from 'node:fs/promises'
let input = Buffer.alloc(0)
for await (const chunk of process.stdin) {
  input = Buffer.concat([input, chunk])
  if (input.length < 4 || input.length < 4 + input.readUInt32LE()) continue
  const req = JSON.parse(input.subarray(4))
  if (req.type === 'status') process.stdout.write(frame({ ok: true, settingsVersion: 1, languageVersion: 3 }))
  else if (
    req.route?.provider === 'custom' &&
    req.route.anonymous === true &&
    req.route.baseUrl.startsWith('http://127.0.0.1:')
  ) {
    try {
      process.stdout.write(frame(await processRequest(req)))
    } catch (e) {
      process.stdout.write(frame({ ok: false, error: e.message }))
    }
  } else if (req.type === 'connect' && req.route.provider !== 'codex') {
    const provider = req.route.provider
    const sample =
      provider === 'deepseek'
        ? 'deepseek-flash'
        : provider === 'gemini'
          ? 'gemini-3.1-pro-preview'
          : 'gpt-6.3-astra'
    process.stdout.write(
      frame(
        req.key === 'test-secret-12345'
          ? {
              ok: true,
              catalog: {
                provider,
                models: [
                  { id: sample, label: sample, vision: true, efforts: ['low', 'high'] },
                  { id: 'text-only', vision: false, efforts: ['default'] },
                ],
              },
            }
          : { ok: false, error: '密钥无效。' },
      ),
    )
  } else if (req.type === 'forget') process.stdout.write(frame({ ok: true }))
  else if (req.type === 'connect') {
    const first = { id: 'gpt-6-luna', label: 'GPT-6 Luna', vision: true, efforts: ['low', 'medium', 'high'] }
    const second = {
      id: 'gpt-6.3-astra',
      label: 'GPT-6.3 Astra',
      vision: true,
      efforts: ['low', 'medium', 'high', 'xhigh'],
      recommended: true,
    }
    process.stdout.write(
      frame({ ok: true, catalog: { provider: 'codex', plan: 'Pro Lite', models: [first, second] } }),
    )
  } else if (
    req.type === 'adapt' &&
    typeof req.project === 'string' &&
    req.project.trim() &&
    req.context?.uiPrompt
  ) {
    process.stdout.write(
      frame({
        ok: true,
        engine: req.route,
        adaptation: {
          application:
            '针对「' +
            req.project.trim() +
            '」的专属落地写法：保留主视觉越界裁切与左重右大非对称布局，将标题与行动按钮替换为该项目核心动作。',
        },
      }),
    )
  } else if (req.type === 'compare' && Array.isArray(req.images) && req.images.length === 2) {
    process.stdout.write(
      frame({
        ok: true,
        engine: req.route,
        comparison: {
          verdict: '整体色相接近，但卡片容器与字距仍偏常规模板。',
          matched: ['保留了朱橙高饱和主色与黑底胶囊主按钮。'],
          drifts: [
            {
              issue: '文字外侧多了浅色卡片容器',
              why: '切碎了原本一色到底的海报底色，削弱主次对比。',
              fix: '移除多余圆角容器，让粗黑标题直接落在一整块纯色底上。',
            },
          ],
          fixPrompt: '移除文字周围的白色圆角卡片，恢复整页单一高饱和纯色底，并收紧大标题字距与行距。',
        },
      }),
    )
  } else if (
    req.type === 'analyze' &&
    req.mode === 'deep' &&
    req.project === '' &&
    (!req.precise
      ? req.measures === undefined
      : req.measures?.[0]?.boxes.length >= 2 &&
        req.measures[0].width === 1440 &&
        req.measures[0].height === 1050)
  ) {
    const sample = JSON.parse(await readFile(new URL('../public/samples/orbit.json', import.meta.url), 'utf8'))
    const techniques = structuredClone(sample.techniques)
    if (req.combine && req.images.length >= 2) {
      techniques[1].spot = { image: 2, x: 50, y: 40, w: 40, h: 30 }
      techniques[0].extraSpots = [{ image: 2, x: 30, y: 50, w: 25, h: 25 }]
    }
    const prompts = {
      ...sample.prompts,
      spec: req.precise
        ? ':root {\n  --bg-accent: #FF5828;\n  --ink-primary: #11120F;\n  --ink-on-dark: #F5F0DF;\n}\n/* 主按钮圆角保持高度 50%，大背景保持直边 */'
        : '',
    }
    process.stdout.write(
      frame({ ok: true, engine: req.route, report: { ...sample, techniques, prompts, application: '' } }),
    )
  } else if (req.project === '取消测试') {
    continue
  } else if (
    req.project === '连接失败测试' &&
    req.images.length === 1 &&
    !req.url &&
    !req.author &&
    !req.title &&
    req.note === '' &&
    req.lens === 'UX 体验'
  )
    process.stdout.write(frame({ ok: false, error: '测试用连接已中断。' }))
  else process.stdout.write(frame({ ok: false, error: '请求内容和预期不符。' }))
  break
}
