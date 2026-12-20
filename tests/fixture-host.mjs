// Stand-in for a disconnected or slow assistant. Only registered in a test profile.
import { frame, processRequest } from '../bridge/host.mjs'
import { readFile } from 'node:fs/promises'
let input = Buffer.alloc(0)
for await (const chunk of process.stdin) {
  input = Buffer.concat([input, chunk])
  if (input.length < 4 || input.length < 4 + input.readUInt32LE()) continue
  const req = JSON.parse(input.subarray(4))
  if (req.type === 'status') process.stdout.write(frame({ ok: true, settingsVersion: 1, languageVersion: 2 }))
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
    req.type === 'analyze' &&
    req.mode === 'deep' &&
    req.project === '' &&
    req.measures?.[0]?.boxes.length >= 2 &&
    req.measures[0].width === 1440 &&
    req.measures[0].height === 1050
  ) {
    const sample = JSON.parse(await readFile(new URL('../public/samples/orbit.json', import.meta.url), 'utf8'))
    process.stdout.write(frame({ ok: true, engine: req.route, report: { ...sample, application: '' } }))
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
