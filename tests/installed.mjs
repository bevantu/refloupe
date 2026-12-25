// Test the complete installed host, including binary messaging. Only the
// loopback model is simulated. No login, paid account or stored key is used.
import { strict as assert } from 'node:assert'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { setup } from './support.mjs'

const { page, problems, snap, close } = await setup({ native: true })
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const sample = JSON.parse(await readFile('public/samples/orbit.json', 'utf8'))
const posts = []
const server = createServer(async (req, res) => {
  res.setHeader('content-type', 'application/json')
  if (req.url === '/v1/models' && req.method === 'GET') {
    res.end(JSON.stringify({ data: [{ id: 'test-vision', input_modalities: ['text', 'image'] }] }))
  } else if (req.url === '/v1/chat/completions' && req.method === 'POST') {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    posts.push(JSON.parse(Buffer.concat(chunks)))
    res.end(
      JSON.stringify({
        model: 'test-vision',
        choices: [
          { message: { content: JSON.stringify({ ...sample, application: '' }) }, finish_reason: 'stop' },
        ],
      }),
    )
  } else {
    res.writeHead(404)
    res.end()
  }
})
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  if (process.env.REFLOUPE_BUNDLE?.endsWith('-Windows') && process.platform !== 'win32') {
    await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { value: 'Win32' }))
    await page.reload()
  }
  await page.locator('.sample').first().click()
  await click('加入收藏并打开')
  await click('设置')
  await page.getByLabel('服务商与连接方式').selectOption('custom')
  await page.getByLabel('服务地址').fill('http://127.0.0.1:' + server.address().port + '/v1')
  await page.getByLabel('本机服务不需要密钥').check()
  await click('连接本机服务')
  await page.locator('dialog .msg.success').waitFor({ timeout: 20000 })
  assert.equal(await page.getByLabel('快速分析模型').inputValue(), 'custom|test-vision')
  assert.equal(posts.length, 0)
  await snap('installed-connection')
  await click('关闭窗口')
  await click('再次分析')
  await page.getByRole('button', { name: /^快速分析/ }).click()
  await click('开始快速分析')
  await page.locator('.engine-receipt').waitFor({ timeout: 20000 })
  assert.equal(posts.length, 1)
  assert.equal(posts[0].model, 'test-vision')
  assert.match(posts[0].messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,\/9j\//)
  await page.reload()
  assert.match(await page.locator('.engine-receipt').innerText(), /test-vision/)
  await snap('installed-report')
  assert.deepEqual(problems, [])
  console.log('安装后的分析助手已通过浏览器连接本机测试服务、发送图片、接收报告及重新打开检查')
} catch (error) {
  await snap('installed-error')
  throw error
} finally {
  server.close()
  await close()
}
