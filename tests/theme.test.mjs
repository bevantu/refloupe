import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { normalizeTheme, resolveTheme } from '../src/shared/theme.ts'

test('normalizeTheme accepts system, light, dark and falls back to system', () => {
  assert.equal(normalizeTheme('system'), 'system')
  assert.equal(normalizeTheme('light'), 'light')
  assert.equal(normalizeTheme('dark'), 'dark')
  for (const invalid of [undefined, null, '', 'auto', 'DARK', 123, {}]) {
    assert.equal(normalizeTheme(invalid), 'system')
  }
})

test('resolveTheme follows system preference only in system mode', () => {
  assert.equal(resolveTheme('system', false), 'light')
  assert.equal(resolveTheme('system', true), 'dark')
  assert.equal(resolveTheme('light', false), 'light')
  assert.equal(resolveTheme('light', true), 'light')
  assert.equal(resolveTheme('dark', false), 'dark')
  assert.equal(resolveTheme('dark', true), 'dark')
})
