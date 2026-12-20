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
  const initial = await page.getByLabel('快速分析模型').inputValue()
  const detail = await page.getByLabel('深度分析模型').inputValue()
  assert.ok(initial.startsWith('codex|') && detail.startsWith('codex|'))
  console.log('订阅设置', initial, detail)
  await page.getByRole('button', { name: '关闭窗口' }).click()
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await snap('settings')
  await page.getByRole('button', { name: '重新检测', exact: true }).click()
  await page.locator('.msg').waitFor({ timeout: 30000 })
  assert.match(await page.locator('.msg').innerText(), /检测成功/)
  assert.deepEqual(problems, [])
} finally {
  await close()
}
