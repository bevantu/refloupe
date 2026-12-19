import { setup } from './support.mjs'
const { page, snap, close, problems } = await setup({ native: true })
try {
  await snap('welcome')
  await page.locator('.sample').first().click()
  await page.getByRole('button', { name: '加入收藏并打开', exact: true }).click()
  await page.getByText('设计拆解', { exact: true }).waitFor()
  await snap('details')
  await page.getByText('AI 提示词', { exact: true }).click()
  await snap('copy')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('button', { name: '连接 ChatGPT', exact: true }).click()
  await page.locator('.msg').waitFor({ timeout: 18000 })
  console.log(await page.locator('.msg').innerText())
  await snap('settings')
  console.log(problems)
} finally {
  await close()
}
