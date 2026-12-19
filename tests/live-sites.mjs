// Network opt-in. Use a fresh profile, collect one public work per host locally,
// then remove only this disposable profile. Never sends a work to an AI.
import { setup } from './support.mjs'
import { home } from '../src/shared/sites.ts'
import { strict as assert } from 'node:assert'
const { page: library, context, snap, close } = await setup()
const failed = []
try {
  for (const [name, site] of Object.entries(home)) {
    if (process.argv[2] && !process.argv.slice(2).includes(name)) continue
    const page = await context.newPage()
    page.on('console', (m) => {
      if (m.text().includes('[Design Lens]')) console.log(m.text().slice(0, 140))
    })
    page.on('pageerror', (e) => {
      if (e.stack?.includes('chrome-extension:')) console.log('Extension error', e.message)
    })
    try {
      console.log('Visiting', site)
      const urls = [site]
      if (name === 'Behance')
        urls.push('https://www.behance.net/galleries/ui-ux?locale=en_US', 'https://www.behance.net/')
      let loaded = false
      for (const url of urls) {
        try {
          const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 22000 })
          if (response?.ok()) {
            loaded = true
            break
          }
        } catch (e) {
          console.log(e.message.split('\n')[0])
        }
      }
      if (!loaded) throw Error('HTTP page unavailable')
      const selector = await page.waitForFunction(
        (name) => {
          const img = [...document.querySelectorAll('img,video')].find((el) => {
            const r = el.getBoundingClientRect()
            if (name === 'Awwwards' && !el.closest('.card-site')) return false
            if (name === 'Mobbin' && (el.tagName !== 'IMG' || el.naturalWidth < 100)) return false
            return (
              r.width > 120 &&
              r.height >= 96 &&
              r.width < innerWidth * 1.02 &&
              r.left >= 0 &&
              r.right <= innerWidth &&
              (el.naturalWidth > 75 || !!el.poster || el.videoWidth > 75)
            )
          })
          return img || null
        },
        name,
        { timeout: 20000 },
      )
      const el = selector.asElement()
      if (name === 'Mobbin')
        console.log(
          'sample images',
          await page.evaluate(() =>
            [...document.images]
              .filter((el) => el.clientWidth > 120)
              .slice(0, 8)
              .map((el) => [el.width, el.height, el.naturalWidth, el.alt, el.currentSrc.slice(0, 105)]),
          ),
        )
      await el.scrollIntoViewIfNeeded()
      const details = await el.evaluate((el) => ({
        title: el.alt,
        domain: (el.currentSrc || el.src || el.poster || '').split('/')[2],
        authors: [
          ...(
            el.closest('.shot2-item,article,.card-site,[class*="ProjectCover-root"]') ||
            el.parentElement?.parentElement?.parentElement?.parentElement?.parentElement ||
            document
          ).querySelectorAll('a'),
        ]
          .slice(0, 8)
          .map((a) => [
            a.innerText?.slice(0, 36),
            a.className?.slice?.(0, 55),
            a.getAttribute('href')?.slice(0, 60),
          ]),
      }))
      console.log('Media', JSON.stringify(details))
      await page.waitForLoadState('load', { timeout: 5000 }).catch(() => {})
      await el.scrollIntoViewIfNeeded()
      const target = await el.boundingBox()
      const tx = target.x + target.width * 0.44,
        ty = Math.max(40, Math.min(target.y + target.height * 0.48, 850))
      console.log(
        'at',
        tx,
        ty,
        await page.evaluate(
          ([x, y]) =>
            document
              .elementsFromPoint(x, y)
              .slice(0, 6)
              .map((e) => e.tagName + '.' + String(e.className).slice(0, 52)),
          [tx, ty],
        ),
      )
      await page.mouse.move(tx, ty, { steps: 9 })
      const container = page.locator('html > div[style*="2147483646"]')
      await container.waitFor({ state: 'attached', timeout: 4500 })
      await page.waitForFunction(
        () => document.querySelector('html > div[style*="2147483646"]')?.style.display === 'block',
        null,
        { timeout: 2000 },
      )
      let pos
      for (let i = 0; i < 4; i++) {
        await page.mouse.move(tx + 1 + i, ty + 1, { steps: 4 })
        await page.waitForFunction(
          () => document.querySelector('html > div[style*="2147483646"]')?.style.display === 'block',
          null,
          { timeout: 2000 },
        )
        pos = await container.evaluate((e) => {
          const r = e.getBoundingClientRect()
          return { x: r.x, y: r.y }
        })
        await page.mouse.move(pos.x + 35, pos.y + 17)
        if (await container.evaluate((e, p) => document.elementFromPoint(p.x + 35, p.y + 17) === e, pos)) break
      }
      console.log(
        'button ready',
        await container.evaluate((e, p) => document.elementFromPoint(p.x + 35, p.y + 17) === e, pos),
      )
      await snap('site-' + name, page)
      await page.mouse.move(pos.x + 43, pos.y + 17, { steps: 3 })
      await page.mouse.down()
      await page.mouse.up()
      await snap('after-' + name, page)
      if (name === 'Mobbin')
        console.log(
          'Hover',
          await page.evaluate(() =>
            [...document.querySelectorAll('video')]
              .slice(0, 2)
              .map((v) => [
                v.currentSrc.slice(0, 90),
                v.readyState,
                v.videoWidth,
                v.poster,
                v.parentElement?.querySelector('img')?.currentSrc.slice(0, 70),
              ]),
          ),
        )
      await library
        .getByRole('button', { name: /查看 / })
        .filter({ hasText: name })
        .first()
        .waitFor({ state: 'attached', timeout: 15500 })
      const card = library.locator('article.card').filter({ hasText: name }).first()
      console.log('Saved', name, (await card.innerText()).slice(0, 150))
      await library.bringToFront()
      await card.locator('.card-open').click()
      const link = await library.locator('a.text-link').getAttribute('href')
      assert.ok(link?.startsWith('https://'))
      console.log('Link', link)
      await library.locator('.back').click()
    } catch (e) {
      console.error(name, e.message.slice(0, 290))
      console.log('library', await library.locator('.card-info h3').allTextContents())
      failed.push(name)
      await snap('issue-' + name, page).catch(() => {})
    } finally {
      await page.close()
    }
  }
  await snap('live-saved', library)
} finally {
  await close()
}
if (failed.length) {
  console.log('需复查', failed)
  process.exitCode = 1
}
