import { setup } from './support.mjs'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const { context, page, problems, snap, close } = await setup()
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const text = (s) => page.getByText(s, { exact: true })
const click = async (target) => button(target).click()
const title = () => page.locator('.meta h2').innerText()
const checkWidth = async (width, height) => {
  await page.setViewportSize({ width, height })
  const dims = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
  assert.ok(dims[0] <= dims[1] + 1, 'horizontal overflow: ' + dims)
}
async function dismiss() {
  if (await page.locator('.toast').count()) await click('关闭提示')
}
const inputFiles = async (selector, paths) => page.locator(selector).setInputFiles(paths)
try {
  await checkWidth(1440, 920)
  await snap('welcome')
  await checkWidth(1224, 589)
  await snap('laptop')
  await checkWidth(390, 844)
  await snap('mobile')
  await click('打开导航')
  await page.locator('aside').waitFor()
  await click('关闭导航')
  await checkWidth(1440, 920)
  await page.locator('.sample').first().click()
  await snap('exercise')
  await click('返回')
  assert.equal(await page.locator('.title-row h1 span').textContent(), '0')
  await page.locator('.sample').first().click()
  await page.getByRole('button', { name: '加入收藏并打开', exact: true }).click()
  await text('设计拆解').waitFor()
  assert.equal(await title(), 'Orbit · 黑胶唱片')
  assert.equal(await page.locator('.palette button').count(), 6)
  await dismiss()
  await snap('details')
  const mark = page.locator('.pin-toggle')
  assert.equal(await mark.count(), 2)
  await mark.first().click()
  await page.locator('.art-pin').waitFor()
  await snap('pin')
  async function checkPin(x, y) {
    const pin = await page.locator('.art-pin').boundingBox()
    const image = await page.locator('.art-space img').boundingBox()
    assert.ok(Math.abs(pin.x + pin.width / 2 - image.x - image.width * x) < 1)
    assert.ok(Math.abs(pin.y + pin.height / 2 - image.y - image.height * y) < 1)
    assert.ok(Math.abs(image.width / image.height - 1440 / 1050) < 0.01)
  }
  await checkPin(0.97, 0.3)
  await mark.last().click()
  await checkPin(0.2, 0.51)
  await checkWidth(390, 844)
  await checkPin(0.2, 0.51)
  const badge = await page.locator('.pin-label').boundingBox()
  const marker = await page.locator('.art-pin').boundingBox()
  assert.ok(marker.y + marker.height < badge.y)
  await snap('mobile-pin')
  await page.keyboard.press('Escape')
  await page.locator('.art-pin').waitFor({ state: 'detached' })
  await checkWidth(1440, 920)
  await click('放大查看')
  await page.locator('.zoom img').click()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'detached' })
  await page.locator('.palette button').first().click()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^#[0-9A-F]{6}$/)
  await click('AI 提示词')
  await dismiss()
  await snap('copy')
  await click('复制提示词')
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    await page.locator('.prompt').textContent(),
  )
  const exportPromise = page.waitForEvent('download')
  await click('导出 DESIGN.md')
  const doc = await exportPromise
  assert.equal(doc.suggestedFilename(), 'DESIGN.md')
  const markdown = await readFile(await doc.path(), 'utf8')
  assert.match(markdown, /越界构图/)
  assert.match(markdown, /吉他初学者/)
  const portable = await page.locator('.prompt').innerText()
  assert.doesNotMatch(portable, /音乐|唱片|吉他|和弦|指板|专辑|试听/)
  assert.match(portable, /形态与曲率/)
  await click('项目提示词')
  assert.match(await page.locator('.prompt').innerText(), /吉他初学者/)
  await click('通用设计语言')
  assert.equal(await page.locator('.prompt').innerText(), portable)
  const plainText = page.waitForEvent('download')
  await click('导出通用设计语言')
  assert.equal((await readFile(await (await plainText).path(), 'utf8')).trim(), portable)
  await click('加入最爱')
  await click('编辑作品')
  await page.getByLabel('个人备注').fill('对比很强，喜欢唱片的裁切')
  await page.getByLabel('标签', { exact: true }).fill('音乐，海报,音乐')
  await click('保存修改')
  await text('对比很强，喜欢唱片的裁切').waitFor()
  await inputFiles('.strip input[type=file]', 'public/samples/ridge.webp')
  await page.locator('.thumb').nth(1).waitFor()
  await click('上一张')
  await click('下一张')
  await click('移除这张')
  await click('移除')
  await page.locator('.thumb').nth(1).waitFor({ state: 'detached' })
  await checkWidth(375, 812)
  await snap('mobile-detail')
  await checkWidth(1440, 920)
  await click('再次分析')
  await page.getByRole('button', { name: /深度分析/ }).click()
  await page.getByLabel('分析视角').selectOption('UX 体验')
  await page.getByPlaceholder(/比如，为吉他/).fill('吉他学习')
  await click('复制分析要求')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  assert.ok(prompt.includes('吉他学习') && prompt.includes('深入') && prompt.includes('UX'))
  await click('连接大模型进行分析')
  await click('连接 ChatGPT')
  await page.locator('.msg.error').waitFor()
  await click('关闭窗口')
  await click('灵感库')
  await text('设计词汇').click()
  await page.locator('.term').first().waitFor()
  await snap('terms')
  await page.locator('.term').first().click()
  await text('设计拆解').waitFor()
  await click('灵感库')
  await text('我的最爱').click()
  await page.locator('.card-open').waitFor()
  assert.equal(await page.locator('.card').count(), 1)
  await click('新建文件夹')
  await page.getByLabel('文件夹名称').fill('产品参考')
  await click('创建')
  await page.getByRole('heading', { name: /产品参考/ }).waitFor()
  await page.locator('.top').getByRole('button', { name: '添加作品' }).click()
  await inputFiles('dialog input[type=file]', ['public/samples/studio.webp', 'public/samples/ridge.webp'])
  await page.getByLabel('作品名称').fill('财务与投资概览')
  await page.getByLabel('作者', { exact: true }).fill('测试工作室')
  await page.getByLabel('作品链接').fill('javascript:bad')
  await click('保存作品')
  await page.locator('.error').waitFor()
  await page.getByLabel('作品链接').fill('https://design.example.com/show')
  await click('保存作品')
  await page.locator('.analysis-panel').waitFor()
  assert.equal(await title(), '财务与投资概览')
  await dismiss()
  await snap('multi')
  await checkWidth(1224, 589)
  await snap('laptop-detail')
  const cta = await page.locator('.analysis-form .full').boundingBox()
  const desc = await page.locator('.analysis-form textarea').boundingBox()
  assert.ok(cta.y + cta.height < 589 && cta.y >= desc.y + desc.height, JSON.stringify({ cta, desc }))
  await checkWidth(1440, 920)
  await click('选择画面 1')
  await click('选择画面 2')
  await text('至少选一张画面才能分析。').waitFor()
  await inputFiles('.strip input[type=file]', 'public/samples/orbit.webp')
  await button('选择画面 3').waitFor()
  assert.equal(await button('选择画面 3').getAttribute('aria-pressed'), 'true')
  assert.equal(await button('选择画面 1').getAttribute('aria-pressed'), 'false')
  await click('移除这张')
  await click('移除')
  await button('选择画面 3').waitFor({ state: 'detached' })
  await click('选择画面 1')
  await click('选择画面 2')
  await click('灵感库')
  await page.getByRole('heading', { name: /产品参考/ }).waitFor()
  await click('管理文件夹')
  await click('重命名')
  await page.getByLabel('文件夹名称').fill('产品设计')
  await click('保存')
  await page.getByRole('heading', { name: /产品设计/ }).waitFor()
  await click('管理文件夹')
  await click('删除文件夹')
  await button('删除文件夹', page.locator('dialog')).click()
  await page.getByRole('heading', { name: /全部收藏/ }).waitFor()
  assert.equal(await page.locator('.card').count(), 2)
  const search = page.getByLabel('搜索收藏')
  await search.fill('测试工作室')
  assert.equal(await page.locator('.card').count(), 1)
  await search.fill('紧排大字')
  assert.equal(await page.locator('.card').count(), 1)
  await search.fill('没有这条记录')
  await text('没有找到匹配的作品').waitFor()
  await click('清除筛选')
  await click('按来源筛选')
  await click('design.example.com')
  assert.equal(await page.locator('.card').count(), 1)
  await click('不限来源')
  await click('按来源筛选')
  await click('切换为瀑布流')
  await page.locator('.waterfall').waitFor()
  await click('切换为等高网格')
  await click('融合分析')
  await page.locator('.card-open').nth(0).click()
  await page.locator('.card-open').nth(1).click()
  await click('下一步')
  await text('融合设计').waitFor()
  await page.locator('.mix-inputs input').first().fill('借鉴色彩')
  await snap('mix')
  await click('关闭窗口')
  await click('退出多选')
  console.log('保存、备注、追加、词汇、报告、搜索、项目、文件夹、隐私检查通过')
  // Five independent fixture structures. External requests never leave this context.
  const sites = [
    ['Dribbble', 'dribbble.com', 'shots/a', 'shot2-item', 'hoverable display-contents'],
    ['Behance', 'www.behance.net', 'gallery/2/Demo', 'ProjectCover-root-xx', 'owner'],
    ['Layers', 'layers.to', 'layers/cool', 'layer-card', 'author'],
    ['Awwwards', 'www.awwwards.com', 'sites/example', 'card-site', 'avatar-name__link'],
    ['Mobbin', 'mobbin.com', 'screens/123', 'product', 'owner'],
  ]
  const samples = ['studio', 'orbit', 'ridge', 'orbit', 'studio']
  for (const [i, [name, host, path, card, author]] of sites.entries()) {
    const tab = await context.newPage()
    const url = 'https://' + host + '/review'
    // A transparent project link overlays a pointer-events:none cover on Behance.
    // The author and link are siblings of the image rather than its ancestors.
    const behance = name === 'Behance'
    const imageURL = 'https://mir-s3-cdn-cf.behance.net/design-lens-test/fixture.webp'
    if (behance)
      await context.route(imageURL, (r) =>
        r.fulfill({ path: 'public/samples/orbit.webp', contentType: 'image/webp' }),
      )
    const body = behance
      ? `<meta charset="utf-8"><title>设计练习</title>
    <style>body{font-family:sans-serif;margin:84px} .Cover-wrapper{position:relative;width:400px} .Cover-overlay{position:absolute;inset:0} .Cover-overlay a{display:block;width:100%;height:100%} img{display:block;width:400px;pointer-events:none}</style>
    <div class="ProjectCoverNeue-root-fixture">
      <div class="ProjectCoverNeue-cover-fixture">
        <div class="Cover-wrapper">
          <img alt="Behance 练习" src="${imageURL}">
          <div class="Cover-overlay"><a class="ProjectCoverNeue-coverLink" href="/${path}" aria-label="作品详情"></a></div>
        </div>
        <div><a class="Owners-owner-test" href="/artist">设计者 ${i + 1}</a></div>
      </div>
    </div>`
      : `<meta charset="utf-8"><title>作品精选</title><style>body{margin:80px;font:20px sans-serif}img{display:block;width:520px;height:380px}</style>
   <article class="${card}" data-testid="card"><a href="/${path}"><img alt="${name} 练习" src="/exercise.webp"></a><div class="Owner"><a class="${author}" data-testid="app-name" href="/artist">设计者 ${i + 1}</a></div></article>`
    await tab.route('**/*', async (r) => {
      if (r.request().url() === imageURL) return r.fallback()
      if (r.request().url() === url) return r.fulfill({ body, contentType: 'text/html' })
      if (r.request().url().endsWith('exercise.webp'))
        return r.fulfill({ path: 'public/samples/' + samples[i] + '.webp', contentType: 'image/webp' })
      return r.abort()
    })
    await tab.goto(url)
    const image = tab.locator(behance ? '.Cover-overlay a' : 'img').first()
    await image.hover()
    const hostElement = tab.locator('html > div[style*="2147483646"]')
    await hostElement.waitFor({ state: 'attached' })
    const save = async () => {
      const pos = await hostElement.evaluate((e) => {
        const rect = e.getBoundingClientRect()
        return [rect.x + 44, rect.y + 18]
      })
      await tab.mouse.click(...pos)
    }
    await save()
    await page
      .locator('.card')
      .filter({ hasText: name + ' 练习' })
      .waitFor({ state: 'attached' })
    assert.equal(tab.url(), url)
    if (!i) {
      await tab.mouse.move(20, 30)
      await tab.waitForFunction(
        () => document.querySelector('html > div[style*="2147483646"]')?.style.display === 'none',
      )
      await image.hover()
      await tab.waitForFunction(
        () => document.querySelector('html > div[style*="2147483646"]')?.style.display === 'block',
      )
      await save()
      await tab.waitForFunction(() => document.querySelector('html > div[style*="2147483646"]')?.style.left)
    }
    await tab.close()
    await page.bringToFront()
    await click('查看 ' + name + ' 练习')
    assert.equal(await page.locator('.meta a').getAttribute('href'), 'https://' + host + '/' + path)
    assert.match(await page.locator('.byline').innerText(), new RegExp('设计者 ' + (i + 1)))
    await click('灵感库')
    await page
      .locator('.card')
      .nth(2 + i)
      .waitFor()
    assert.equal(await page.locator('.card').count(), 3 + i)
  }
  console.log('五类页面的按钮、去重、来源、作者与链接通过')
  await page.reload()
  await page.locator('.card').nth(6).waitFor()
  await snap('gallery-test')
  await checkWidth(390, 844)
  await snap('small-gallery')
  await checkWidth(1420, 900)
  await page.locator('.side-foot button').click()
  await click('数据与隐私')
  const download = page.waitForEvent('download')
  await click('导出备份')
  const backup = await download
  const pack = await readFile(await backup.path())
  assert.equal(JSON.parse(pack.toString()).items.length, 7)
  await click('关闭窗口')
  await click('查看 Mobbin 练习')
  await click('删除作品')
  await button('删除作品', page.locator('dialog')).click()
  await page.locator('.side-foot button').click()
  await click('数据与隐私')
  const restore = async (buffer) =>
    inputFiles('dialog input[type=file]', { name: 'backup.json', mimeType: 'application/json', buffer })
  await restore(Buffer.from('{}'))
  await page.locator('.msg.error').waitFor()
  await restore(pack)
  await page.getByText(/新增 1 件/).waitFor()
  await restore(pack)
  await page.getByText(/新增 0 件/).waitFor()
  await click('关闭窗口')
  assert.equal(await page.locator('.card').count(), 7)
  assert.deepEqual(problems, [])
  console.log('重新加载、删除、无效备份处理、合并恢复与再次导入通过')
} catch (e) {
  await snap('error')
  console.log(problems)
  throw e
} finally {
  await close()
}
