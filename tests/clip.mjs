import { setup } from './support.mjs'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
const { page, problems, snap, close, root } = await setup()
const button = (name) => page.getByRole('button', { name, exact: true })
try {
  const path = join(root, '交互练习.webm')
  // Original practice illustrations only. No recording or microphone access is needed.
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    ...['orbit', 'studio', 'ridge'].flatMap((img) => [
      '-loop',
      '1',
      '-framerate',
      '12',
      '-t',
      '1',
      '-i',
      'public/samples/' + img + '.webp',
    ]),
    '-filter_complex',
    '[0:v][1:v][2:v]concat=n=3:v=1:a=0,scale=720:524,format=yuv420p[out]',
    '-map',
    '[out]',
    '-an',
    '-c:v',
    'libvpx-vp9',
    '-speed',
    '5',
    '-threads',
    '2',
    path,
  ])
  await button('添加作品').first().click()
  const input = page.locator('dialog input[type=file]')
  await input.setInputFiles({ name: '损坏.webm', mimeType: 'video/webm', buffer: Buffer.from('invalid') })
  await page.getByRole('alert').waitFor()
  await button('返回').click()
  await input.setInputFiles(path)
  const video = page.locator('video')
  await button('截取当前画面').click()
  await page.locator('.clip-thumb').waitFor()
  await button('截取当前画面').click()
  await page.getByRole('alert').waitFor()
  await page.locator('.clip-shot .icon').click()
  await button('均匀取 6 张').click()
  await page.locator('.clip-shot').nth(5).waitFor()
  const times = await page.locator('.clip-thumb').allTextContents()
  assert.deepEqual(times, [...times].sort())
  assert.equal(await video.evaluate((v) => v.muted), true)
  await snap('clip')
  await page.locator('.clip-thumb').nth(2).click()
  assert.equal(
    Math.round((await video.evaluate((v) => v.currentTime)) * 100),
    Math.round(parseFloat(times[2]) * 100),
  )
  await page.locator('.clip-shot .icon').nth(3).click()
  await button('使用所选画面').click()
  assert.equal(await page.getByLabel('作品名称').inputValue(), '交互练习')
  assert.equal(await page.locator('.file-preview').count(), 5)
  await button('保存作品').click()
  await page.locator('.viewer img').waitFor()
  await button('画面 5').click()
  await page
    .locator('.size')
    .filter({ hasText: times.at(-1) })
    .waitFor()
  if (await button('关闭提示').count()) await button('关闭提示').click()
  await snap('clip-saved')
  await button('设置').click()
  await button('数据与隐私').click()
  const out = page.waitForEvent('download')
  await button('导出备份').click()
  const file = await out
  const exported = JSON.parse(await readFile(await file.path(), 'utf8'))
  assert.ok(exported.images.every((s) => s.type === 'image/webp' && Number.isInteger(s.timeMs)))
  assert.equal(exported.images.length, 5)
  assert.deepEqual(problems, [])
  console.log('录屏无效文件、手动选取、重复提示、等距选取、移除、时间顺序、选图及备份通过', times)
} catch (e) {
  console.log(problems)
  await snap('clip-error')
  throw e
} finally {
  await close()
}
