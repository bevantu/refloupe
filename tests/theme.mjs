import { strict as assert } from 'node:assert'
import { base, setup } from './support.mjs'

const { context, page, problems, snap, close } = await setup()
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const click = (name, root = page) => button(name, root).click()

try {
  // 1. Default system mode under light OS
  await page.emulateMedia({ colorScheme: 'light' })
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
    'rgb(255, 255, 255)',
  )

  // 2. Follow OS dark preference live
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
    'rgb(23, 23, 21)',
  )

  // 3. Settings -> 外观 tab shows system active and dark resolved
  await page.locator('.side-foot button').click()
  await click('外观')
  assert.equal(await button('跟随系统').getAttribute('aria-pressed'), 'true')
  await page.getByText('当前已跟随系统，显示为深色模式。').waitFor()
  await snap('dark-settings')

  // 4. Narrow mobile viewport Settings dialog has no horizontal overflow
  await page.setViewportSize({ width: 390, height: 820 })
  assert.equal(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), true)
  await page.setViewportSize({ width: 1440, height: 960 })

  // 5. Switch to 浅色 overrides OS dark and persists across reload
  await click('浅色')
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
  await click('关闭窗口')
  await page.reload()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')

  // 6. Quick toggle button switches to dark and persists across reload
  await click('切换深色模式')
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
  await page.reload()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
  await snap('dark-welcome')

  // 7. Open sample in dark mode and check mobile overflow
  await page.locator('.sample').first().click()
  await click('加入收藏并打开')
  await page.getByText('设计拆解', { exact: true }).waitFor()
  if (await page.locator('.toast').count()) await click('关闭提示')
  await snap('dark-detail')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
  await page.setViewportSize({ width: 1440, height: 960 })

  // 8. Popup opens in dark mode and live-syncs when library changes theme
  const popup = await context.newPage()
  await popup.setViewportSize({ width: 324, height: 320 })
  await popup.goto(base + 'popup.html')
  await popup.locator('header').waitFor()
  assert.equal(await popup.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await popup.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(23, 23, 21)')
  await snap('dark-popup', popup)

  // 9. Switch back to 浅色 in library -> popup syncs live without reload
  await page.bringToFront()
  await click('切换浅色模式')
  await popup.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  assert.equal(
    await popup.evaluate(() => getComputedStyle(document.body).backgroundColor),
    'rgb(252, 252, 250)',
  )
  await popup.close()

  assert.deepEqual(problems, [])
  console.log('深色模式跟随系统、手动切换、持久化、移动端适配与弹窗实时同步通过')
} catch (e) {
  await snap('dark-error')
  console.log(problems)
  throw e
} finally {
  await close()
}
