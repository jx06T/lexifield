import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createPrompt } from '../src/prompt.js'

const template = readFileSync(
  new URL('../src/data/master-prompt.md', import.meta.url),
  'utf8',
)
const prompt = createPrompt(template)

test('目前教材的半面、輪次和命名方式集中於可編輯補充', () => {
  assert.match(prompt.defaultSupplement, /每半面為一輪/)
  assert.match(prompt.defaultSupplement, /40–50/)
  assert.match(prompt.defaultSupplement, /Level \{級別\}｜第\{輪次\}輪/)
  const custom = '- 每 20 個詞條為一輪。\n- 名稱格式為「Unit $&」。'
  const composed = prompt.compose(custom)
  assert.ok(composed.includes(custom))
  assert.doesNotMatch(composed, /每半面|40–50|textbook-supplement/)
  assert.match(composed, /## 網站匯入格式/)
  assert.match(composed, /語塊與自然搭配/)
  assert.match(composed, /每則例句的 highlights/)
})

test('清空補充仍可複製完整教學規則與 JSON 格式', () => {
  const composed = prompt.compose(' \n ')
  assert.doesNotMatch(composed, /### 教材補充|教材補充:start/)
  assert.match(composed, /同一用法通常只給一個優質例句/)
  assert.match(composed, /只輸出合法 JSON/)
})
