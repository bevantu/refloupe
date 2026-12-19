// Stand-in for a disconnected or slow assistant. Only registered in a test profile.
import { frame } from '../bridge/host.mjs'
let input = Buffer.alloc(0)
for await (const chunk of process.stdin) {
  input = Buffer.concat([input, chunk])
  if (input.length < 4 || input.length < 4 + input.readUInt32LE()) continue
  const req = JSON.parse(input.subarray(4))
  if (req.type === 'status') process.stdout.write(frame({ ok: true, provider: 'ChatGPT · Codex' }))
  else if (req.project === '取消测试') {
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
