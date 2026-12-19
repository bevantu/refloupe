import { setup, base } from './support.mjs'
import { EXTENSION_ID } from '../bridge/identity.mjs'
import { strict as assert } from 'node:assert'
const { page, context, snap, close } = await setup()
try {
  const source = await context.newPage()
  await source.route('https://example.org/demo', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<meta charset=utf-8><title>测试页面</title><style>*{margin:0}body{background:#f4edca;padding:60px;color:#343328;font:40px sans-serif}p{background:#f76939;padding:36px}</style><p>测试颜色 · Design Lens</p>',
    }),
  )
  await source.goto('https://example.org/demo')
  await source.bringToFront()

  const browser = await context.browser().newBrowserCDPSession()
  const targetInfo = (await browser.send('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos.find(
    (t) => t.url === source.url(),
  )
  const trigger = async () => {
    await source.bringToFront()
    await browser.send('Extensions.triggerAction', { id: EXTENSION_ID, targetId: targetInfo.targetId })
  }
  await trigger()
  const poll = async (f) => {
    const end = Date.now() + 7500
    do {
      const val = await f()
      if (val) return val
      await new Promise((r) => setTimeout(r, 60))
    } while (Date.now() < end)
    throw Error('等待工具栏弹窗超时')
  }
  async function popup() {
    const target = await poll(async () =>
      (await browser.send('Target.getTargets')).targetInfos.find((t) => t.url === base + 'popup.html'),
    )
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId: target.targetId })
    let serial = 0
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++serial
        const handler = (ev) => {
          if (ev.sessionId !== sessionId) return
          const data = JSON.parse(ev.message)
          if (data.id !== id) return
          browser.off('Target.receivedMessageFromTarget', handler)
          if (data.error) reject(Error(data.error.message))
          else resolve(data.result)
        }
        browser.on('Target.receivedMessageFromTarget', handler)
        browser
          .send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) })
          .catch(reject)
      })
    const evaluate = async (expression) =>
      (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value
    await poll(() => evaluate('!!document.querySelector("button:not(:disabled)")'))
    console.log(await evaluate('document.body.innerText'))
    return { send, evaluate }
  }
  const { send, evaluate } = await popup()
  const { writeFile } = await import('node:fs/promises')
  const shot = await send('Page.captureScreenshot')
  await writeFile('artifacts/popup.png', Buffer.from(shot.data, 'base64'))
  const cropPage = context.waitForEvent('page', { timeout: 10000 })
  await evaluate("document.querySelector('.primary').click()")
  const crop = await cropPage
  await crop.locator('.crop-img').waitFor()
  const rect = await crop.locator('.crop-img').boundingBox()
  const x = rect.x + 100,
    y = rect.y + 70
  await crop.mouse.move(x, y)
  await crop.mouse.down()
  await crop.mouse.move(x + 422, y + 220, { steps: 8 })
  await crop.mouse.up()
  await snap('crop', crop)
  await crop.getByText('收藏选区', { exact: true }).click()
  await crop.locator('.size').waitFor()
  assert.equal(await crop.locator('.meta h2').innerText(), '测试页面')
  console.log('saved', await crop.locator('.size').innerText())
  await snap('crop-result', crop)
  await crop.close()
  await trigger()
  const second = await popup()
  await second.evaluate("document.querySelectorAll('button')[1].click()")
  await poll(() => second.evaluate('document.body.innerText.includes("已保存到灵感库")'))
  await page.locator('.card').nth(1).waitFor({ state: 'attached' })
  console.log('框选与整屏收藏通过')
} finally {
  await close()
}
