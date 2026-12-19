import { strict as assert } from 'node:assert'
import { setup } from './support.mjs'
const { page, snap, close, problems } = await setup({ native: true })
try {
  await snap('installed-home')
  await page.locator('.sample').first().click()
  await page.getByRole('button', { name: '加入收藏并打开', exact: true }).click()
  await page.getByText('设计拆解', { exact: true }).waitFor()
  await snap('installed-detail')
  await page.getByText('AI 提示词', { exact: true }).click()
  await snap('installed-copy')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('button', { name: '连接 ChatGPT', exact: true }).click()
  await page.locator('.msg').waitFor({ timeout: 18000 })
  console.log(await page.locator('.msg').innerText())
  await snap('settings')
  assert.match(await page.locator('.msg').innerText(), /检测成功/)
  assert.deepEqual(problems, [])
} finally {
  await close()
}
