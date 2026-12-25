import { chromium } from 'playwright'
import { resolve, join } from 'node:path'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
const bundle = process.env.REFLOUPE_BUNDLE || '.'
const source = resolve(bundle, 'bridge')
const { install, quote, files } = await import(pathToFileURL(join(source, 'install.mjs')).href)
const { installWindows } = await import(pathToFileURL(join(source, 'windows-install.mjs')).href)
import { EXTENSION_ID, HOST } from '../bridge/identity.mjs'
export const base = 'chrome-extension://' + EXTENSION_ID + '/'
export async function setup({ native = false, fixture = false } = {}) {
  let ext = resolve(bundle, 'extension')
  const root = await mkdtemp(join(tmpdir(), 'refloupe-test-'))
  const profile = join(root, 'profile')
  const env = {
    ...process.env,
    HOME: root,
    ...(native ? { CODEX_HOME: process.env.CODEX_HOME || join(homedir(), '.codex') } : {}),
  }
  let uninstall, context
  const close = async () => {
    try {
      await context?.close()
    } finally {
      await uninstall?.()
      await rm(root, { recursive: true, force: true, maxRetries: 4 })
    }
  }
  try {
    if (process.platform === 'win32') {
      // Windows uses a per-user registry rather than a per-profile directory.
      // Give this test a unique host even when testing the missing-host UI.
      const host = 'studio.refloupe.test_' + randomUUID().replaceAll('-', '')
      const copy = join(root, 'extension')
      await cp(ext, copy, { recursive: true })
      ext = copy
      const script = join(ext, 'library.js')
      const js = await readFile(script, 'utf8')
      if (!js.includes(HOST)) throw Error('Missing native host in bundle')
      await writeFile(script, js.replaceAll(HOST, host))
      if (native || fixture) {
        const options = { source, files, root, host }
        await installWindows(options)
        uninstall = () => installWindows({ ...options, remove: true })
        if (fixture) {
          const fixtureUrl = pathToFileURL(resolve('tests/fixture-host.mjs')).href
          await writeFile(join(root, 'Refloupe', 'bridge', 'host.mjs'), 'import ' + JSON.stringify(fixtureUrl))
        }
      }
    } else if (native || fixture) {
      for (const browser of ['Google/Chrome', 'Google/Chrome for Testing', 'Chromium']) {
        await install({ root: join(root, 'Library', 'Application Support'), browser })
      }
      await install({ root, browser: 'profile' })
      if (fixture) {
        for (const base of [root, join(root, 'Library', 'Application Support')]) {
          const launcher = join(base, 'Refloupe', 'bridge', 'run')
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
    context = await chromium.launchPersistentContext(profile, {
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
    return { context, page, worker, problems, snap, close, root }
  } catch (err) {
    await close()
    throw err
  }
}
