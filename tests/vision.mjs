import { processRequest } from '../bridge/host.mjs'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
const mode = process.argv.includes('--deep') ? 'deep' : 'quick'
const images = await Promise.all(
  (mode === 'deep' ? ['orbit', 'studio'] : ['orbit']).map(async (name) =>
    (
      await sharp('public/samples/' + name + '.webp')
        .jpeg({ quality: 90 })
        .toBuffer()
    ).toString('base64'),
  ),
)
const start = Date.now()
const response = await processRequest({
  type: 'analyze',
  images,
  mode,
  lens: '综合',
  project: '移动端黑胶唱片收藏与试听工具',
  note: '重点关注主操作和排版',
  palette: [],
  combine: images.length > 1,
})
console.log(
  mode,
  Math.round((Date.now() - start) / 1000) + 's',
  response.ok,
  response.report?.summary,
  response.report?.techniques.map((t) => t.term),
)
await writeFile('artifacts/vision-' + mode + '.json', JSON.stringify(response.report, null, 2))
