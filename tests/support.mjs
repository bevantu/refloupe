import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
const bundle = process.env.DESIGN_LENS_BUNDLE || '.'
const { install, quote } = await import(pathToFileURL(resolve(bundle, 'bridge/install.mjs')).href)
import { EXTENSION_ID } from '../bridge/identity.mjs'
export const base = 'chrome-extension://' + EXTENSION_ID + '/'
export async function setup({ native = false, fixture = false } = {}) {
  const ext = resolve(bundle, 'extension'),
    root = await mkdtemp(join(tmpdir(), 'design-lens-test-'))
  const profile = join(root, 'profile')
  const env = {
    ...process.env,
    HOME: root,
    ...(native ? { CODEX_HOME: process.env.CODEX_HOME || join(process.env.HOME, '.codex') } : {}),
  }
  if (native || fixture) {
    for (const browser of ['Google/Chrome', 'Google/Chrome for Testing', 'Chromium']) {
      await install({ root: join(root, 'Library', 'Application Support'), browser })
    }
    await install({ root, browser: 'profile' })
    if (fixture) {
      for (const base of [root, join(root, 'Library', 'Application Support')]) {
        const launcher = join(base, 'Design Lens', 'bridge', 'run')
        await writeFile(
          launcher,
          '#!/bin/sh\nexec ' +
            quote(process.execPath) +
            ' ' +
            quote(resolve('tests/fixture-host.mjs')) +
            ' "$@"\n',
        )
      }
    }
  }
  await mkdir('artifacts', { recursive: true })
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 960 },
    env,
    args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext],
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const problems = []
  const observe = (page) => {
    page.on('pageerror', (e) => problems.push(e.message))
    page.setDefaultTimeout(8000)
  }
  context.pages().forEach(observe)
  context.on('page', observe)
  const worker =
    context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker', { timeout: 12000 }))
  if (worker.url() !== base + 'worker.js') throw Error('Unexpected worker ' + worker.url())
  const page = context.pages().find((x) => x.url().startsWith(base)) || (await context.newPage())
  await page.goto(base + 'library.html')
  await page.locator('.main-inner').waitFor()
  for (const tab of context.pages()) if (tab !== page) await tab.close()
  const snap = async (name, target = page) => {
    await target.evaluate(() => document.fonts.ready)
    await target.screenshot({ path: 'artifacts/' + name + '.png', animations: 'disabled' })
  }
  const close = async () => {
    await context.close()
    await rm(root, { recursive: true, force: true, maxRetries: 2 })
  }
  return { context, page, worker, problems, snap, close, root }
}
