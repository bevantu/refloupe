import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { setup } from './support.mjs'

const report = JSON.parse(await readFile('public/samples/orbit.json', 'utf8'))
report.sourceTerms = ['黑胶唱片']
report.application = ''
const posts = []
let active = true
const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  if (req.method === 'GET' && req.url === '/v1/models') {
    res.end(
      JSON.stringify({
        data: active
          ? [
              { id: 'canvas', input_modalities: ['image', 'text'] },
              { id: 'words', input_modalities: ['text'] },
              { id: 'unknown' },
            ]
          : [{ id: 'words', input_modalities: ['text'] }],
      }),
    )
  } else if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    const body = []
    for await (const chunk of req) body.push(chunk)
    posts.push(JSON.parse(Buffer.concat(body)))
    res.end(
      JSON.stringify({
        model: 'canvas-2026',
        choices: [{ message: { content: JSON.stringify(report) }, finish_reason: 'stop' }],
      }),
    )
  } else {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = 'http://127.0.0.1:' + server.address().port + '/v1'
const { page, problems, snap, close } = await setup({ fixture: true })
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const label = (name) => page.getByLabel(name, { exact: true })
const service = label('服务商与连接方式')
const quick = label('快速分析模型'),
  deep = label('深度分析模型'),
  qthink = label('快速分析思考强度'),
  dthink = label('深度分析思考强度')
const secret = 'test-secret-12345'
const success = () => page.locator('dialog .msg.success').waitFor()
try {
  await page.locator('.sample').first().click()
  await click('加入收藏并打开')
  await page.locator('.report').waitFor()
  await page.evaluate(() => chrome.storage.local.set({ linked: true }))
  await page.reload()
  await page.waitForFunction(
    async () => !!(await chrome.storage.local.get('modelPreferences')).modelPreferences?.quick,
  )
  await click('设置')
  assert.equal(await quick.inputValue(), 'codex|gpt-6-luna')
  assert.equal(await deep.inputValue(), 'codex|gpt-6.3-astra')
  assert.equal(await qthink.inputValue(), 'low')
  assert.equal(await dthink.inputValue(), 'high')
  await snap('models')
  await deep.selectOption('codex|gpt-6-luna')
  await dthink.selectOption('medium')
  await quick.selectOption('codex|gpt-6.3-astra')
  await qthink.selectOption('xhigh')
  await click('关闭窗口')
  await page.reload()
  await click('设置')
  assert.equal(await deep.inputValue(), 'codex|gpt-6-luna')
  assert.equal(await dthink.inputValue(), 'medium')
  assert.equal(await quick.inputValue(), 'codex|gpt-6.3-astra')
  assert.equal(await qthink.inputValue(), 'xhigh')
  await service.selectOption('openai')
  await snap('models-api')
  await label('API 密钥').fill('dummy-invalid')
  await click('验证并保存')
  await page.locator('dialog .msg.error').waitFor()
  assert.equal(await quick.inputValue(), 'codex|gpt-6.3-astra')
  for (const name of ['openai', 'gemini', 'deepseek']) {
    await service.selectOption(name)
    await label('API 密钥').fill(secret)
    await click('验证并保存')
    await success()
    assert.equal(await label('API 密钥').inputValue(), '')
    assert.equal(await deep.locator('option[value="' + name + '|text-only"]').isDisabled(), true)
  }
  assert.equal(await deep.inputValue(), 'codex|gpt-6-luna')
  await quick.selectOption('gemini|gemini-3.1-pro-preview')
  await deep.selectOption('deepseek|deepseek-flash')
  await dthink.selectOption('high')
  await snap('models-mixed')
  assert.doesNotMatch(
    JSON.stringify(await page.evaluate(() => chrome.storage.local.get(null))),
    new RegExp(secret),
  )
  await click('移除密钥')
  await click('确认移除')
  await page.getByText(/已移除这项连接/).waitFor()
  assert.equal(await deep.inputValue(), '')
  assert.equal(await quick.inputValue(), 'gemini|gemini-3.1-pro-preview')
  await service.selectOption('custom')
  await label('服务地址').fill(base)
  await label('本机服务不需要密钥').check()
  await click('连接本机服务')
  await success()
  await deep.selectOption('custom|unknown')
  await page.getByText(/我已确认 unknown/).waitFor()
  await deep.selectOption('custom|canvas')
  await dthink.selectOption('medium')
  await page.setViewportSize({ width: 390, height: 820 })
  await snap('models-narrow')
  assert.equal(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), true)
  await page.setViewportSize({ width: 1440, height: 960 })
  await snap('models-local')
  await click('关闭窗口')
  await click('再次分析')
  assert.match(await page.locator('.engine-line').innerText(), /Google Gemini API/)
  await page.getByRole('button', { name: /^深度分析/ }).click()
  assert.match(await page.locator('.engine-line').innerText(), /自定义 API.*canvas.*中/)
  assert.ok((await page.locator('.privacy').innerText()).includes(base))
  await click('开始深度分析')
  await page.locator('.engine-receipt').waitFor()
  assert.equal(posts.length, 1)
  assert.equal(posts[0].model, 'canvas')
  assert.equal(posts[0].reasoning_effort, 'medium')
  assert.ok(posts[0].messages[0].content[1].image_url.url.startsWith('data:image/jpeg;base64,/9j/'))
  assert.match(await page.locator('.engine-receipt').innerText(), /canvas-2026.*canvas.*中/)
  await page.reload()
  assert.match(await page.locator('.engine-receipt').innerText(), /canvas-2026/)
  const dl = page.waitForEvent('download')
  await click('导出 DESIGN.md')
  const exported = await readFile(await (await dl).path(), 'utf8')
  assert.match(exported, /自定义 API.*canvas-2026.*中/)
  assert.ok(!exported.includes(secret) && !exported.includes(base))
  await click('设置')
  await click('数据与隐私')
  const pack = page.waitForEvent('download')
  await click('导出备份')
  const archive = await readFile(await (await pack).path(), 'utf8')
  assert.ok(!archive.includes(secret) && !archive.includes(base) && archive.includes('canvas-2026'))
  await click('关闭窗口')
  active = false
  await click('再次分析')
  await click('开始深度分析')
  await page.locator('.analysis-form [role=alert]').waitFor()
  assert.equal(posts.length, 1)
  await click('返回报告')
  assert.match(await page.locator('.engine-receipt').innerText(), /canvas-2026/)
  assert.deepEqual(problems, [])
  console.log(
    '旧连接升级、双模型保存、三家 API 表单、密钥隔离、本机 HTTP 看图、实际型号、报告与备份、失效后停止均通过',
  )
} catch (e) {
  await snap('models-error')
  console.log(problems)
  throw e
} finally {
  await close()
  server.close()
}
