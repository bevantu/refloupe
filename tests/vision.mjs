import { processRequest } from '../bridge/host.mjs'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { measure } from '../src/shared/measure.ts'
import { choiceOf } from '../bridge/models.mjs'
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
const { catalog } = await processRequest({ type: 'connect', route: { provider: 'codex' } })
const selected = choiceOf(catalog, mode)
console.log('selected', selected)
const measures =
  mode === 'deep'
    ? await Promise.all(
        ['orbit', 'studio'].map(async (name) => {
          const {
            data,
            info: { width, height },
          } = await sharp('public/samples/' + name + '.webp')
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true })
          return { width, height, ...measure(new Uint8ClampedArray(data), width, height) }
        }),
      )
    : undefined
const response = await processRequest({
  route: selected,
  measures,
  type: 'analyze',
  images,
  mode,
  lens: '综合',
  project: '给花艺工作室制作预约页面',
  note: '重点关注主操作和排版',
  palette: [],
  combine: images.length > 1,
})
assert.equal(response.engine.model, selected.model)
assert.equal(response.engine.effort, selected.effort)
assert.doesNotMatch(response.report.prompt, /花艺|工作室|黑胶唱片|试听/)
console.log(
  mode,
  response.engine,
  Math.round((Date.now() - start) / 1000) + 's',
  response.ok,
  response.report?.summary,
  response.report?.techniques.map((t) => t.term),
)
await writeFile('artifacts/vision-' + mode + '.json', JSON.stringify(response.report, null, 2))
