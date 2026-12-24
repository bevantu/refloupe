import { build } from 'esbuild'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { EXTENSION_ID } from '../bridge/identity.mjs'
const manifest = JSON.parse(await readFile('public/manifest.json', 'utf8'))
const id = createHash('sha256')
  .update(Buffer.from(manifest.key, 'base64'))
  .digest('hex')
  .slice(0, 32)
  .replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)))
if (id !== EXTENSION_ID) throw Error('本机配套程序与插件标识不一致')
await mkdir('extension/icons', { recursive: true })
await cp('public', 'extension', { recursive: true })
for (const size of [16, 32, 48, 128])
  await sharp('public/logo.svg', { density: 320 })
    .resize(size, size)
    .png()
    .toFile('extension/icons/' + size + '.png')
for (const entry of ['library', 'popup']) {
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><link rel="icon" href="logo.svg"><title>Refloupe · 设计灵感库</title><script src="theme-init.js"></script><link rel="stylesheet" href="${entry}.css"></head>
<body><div id="root"></div><script src="${entry}.js"></script></body></html>`
  await writeFile('extension/' + entry + '.html', html)
}
await build({
  entryPoints: {
    library: 'src/library/index.tsx',
    popup: 'src/popup/index.tsx',
    worker: 'src/worker/index.ts',
    content: 'src/content/index.ts',
    'theme-init': 'src/shared/theme-init.ts',
  },
  bundle: true,
  target: 'chrome120',
  format: 'iife',
  outdir: 'extension',
  logLevel: 'info',
  minify: true,
  legalComments: 'eof',
  define: { 'process.env.NODE_ENV': '"production"' },
})
for (const name of ['react', 'react-dom', 'lucide-react']) {
  await cp('node_modules/' + name + '/LICENSE', 'extension/' + name + '-LICENSE.txt')
}
