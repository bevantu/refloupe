import assert from 'node:assert/strict'
import { setup } from './support.mjs'

const { page, snap, close, problems } = await setup()
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const dialog = page.locator('dialog')
const checkWidth = async () => assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
try {
  // Exercise both variants on every host, without contacting an installed assistant.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: sessionStorage.platform || 'Win32' })
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  assert.equal(await page.locator('.search kbd').innerText(), 'Ctrl K')
  await page.keyboard.press('Control+k')
  assert.ok(await page.getByLabel('搜索收藏').evaluate((el) => el === document.activeElement))
  await page.keyboard.type('Refloupe')
  await page.keyboard.press('Escape')
  assert.equal(await page.getByLabel('搜索收藏').inputValue(), '')
  await snap('windows-gallery')
  await page.getByRole('button', { name: /^设置/ }).click()
  const guide = dialog.locator('.bridge-guide')
  const windows = async () => assert.doesNotMatch(await dialog.textContent(), /Mac|钥匙串|\.command/)
  assert.match(await guide.innerText(), /Node\.js 22.*Windows.*安装分析助手\.cmd/)
  assert.match(await guide.innerText(), /移除分析助手\.cmd/)
  await windows()
  await snap('windows-setup')
  await page.evaluate(() => {
    let update = true
    chrome.runtime.connectNative = () => {
      let receive
      return {
        onMessage: { addListener: (fn) => (receive = fn) },
        onDisconnect: { addListener() {} },
        disconnect() {},
        postMessage({ type, route }) {
          if (type === 'status') {
            receive({ ok: true, settingsVersion: 1, languageVersion: update ? 2 : 3 })
            update = false
          } else if (type === 'connect') {
            receive({ ok: true, catalog: { ...route, models: [{ id: 'test', vision: true }] } })
          } else receive({ ok: type === 'forget' })
        },
      }
    }
  })
  await click('连接 ChatGPT')
  assert.match(await page.getByRole('alert').innerText(), /升级.*安装分析助手\.cmd/)
  await page.getByLabel('服务商与连接方式').selectOption('openai')
  assert.match(await dialog.locator('.service-note').innerText(), /Windows 账户/)
  await page.setViewportSize({ width: 390, height: 810 })
  await checkWidth()
  await snap('windows-api-narrow')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByLabel('API 密钥', { exact: true }).fill('test-key')
  await click('验证并保存')
  await click('断开')
  await page.getByText(/已断开，密钥仍保存在本机/).waitFor()
  await windows()
  await click('连接 API')
  await click('移除密钥')
  await windows()
  await checkWidth()
  await snap('windows-key')
  await click('确认移除')
  await page.getByText(/已移除这项连接/).waitFor()
  await windows()
  await page.evaluate(() => (sessionStorage.platform = 'MacIntel'))
  await page.reload()
  assert.equal(await page.locator('.search kbd').innerText(), '⌘ K')
  await page.getByRole('button', { name: /^设置/ }).click()
  assert.match(await guide.innerText(), /安装分析助手\.command/)
  await page.getByLabel('服务商与连接方式').selectOption('openai')
  assert.match(await dialog.locator('.service-note').innerText(), /Mac 钥匙串/)
  assert.deepEqual(problems, [])
  console.log('模拟 Windows 快捷键、安装与升级提示、密钥操作、窄窗口和 macOS 文案均通过')
} finally {
  await close()
}
