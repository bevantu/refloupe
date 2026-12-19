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
    page.on('pageerror', (e) => {
      if (e.stack?.includes('chrome-extension:')) console.log('Extension error', e.message)
    })
    try {
      console.log('Visiting', site)
      const response = await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 30000 })
      if (!response?.ok()) throw Error('Page unavailable (' + response?.status() + ')')
      const selector = await page.waitForFunction(
        (name) => {
          const img = [...document.querySelectorAll('img,video')].find((el) => {
            const r = el.getBoundingClientRect()
            if (name === 'Awwwards' && !el.closest('.card-site')?.querySelector('a[href*="/sites/"]'))
              return false
            if (name === 'Dribbble' && !el.closest('.shot2-item,article')?.querySelector('a[href*="/shots/"]'))
              return false
            if (name === 'Behance' && !el.closest('[class*="ProjectCover"],article')) return false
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
      await page.waitForLoadState('load', { timeout: 5000 }).catch(() => {})
      await el.scrollIntoViewIfNeeded()
      const target = await el.boundingBox()
      const tx = target.x + target.width * 0.44,
        ty = Math.max(40, Math.min(target.y + target.height * 0.48, 850))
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
      if (!(await container.evaluate((e, p) => document.elementFromPoint(p.x + 35, p.y + 17) === e, pos)))
        throw Error('Collection button is obscured')
      await snap('site-' + name, page)
      await page.mouse.move(pos.x + 43, pos.y + 17, { steps: 3 })
      await page.mouse.down()
      await page.mouse.up()
      await snap('after-' + name, page)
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
      const paths = { Dribbble: '/shots/', Behance: '/gallery/', Awwwards: '/sites/', Layers: '/layers/' }
      if (paths[name]) assert.ok(link.includes(paths[name]), 'Saved page should point to a work: ' + link)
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
