import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeDeck, parseMaterial, template } from '../src/material.js'

const source = readFileSync(
  new URL('../src/data/level4-round12.txt', import.meta.url),
  'utf8',
)

test('教材中的跳號、共有標記、雙語例句和總整理各自保留', () => {
  const d = parseMaterial(source)
  assert.equal(d.level, 4)
  assert.equal(d.words.length, 44)
  assert.equal(
    d.words.find((w) => w.number === '506'),
    undefined,
  )
  assert.equal(d.words.at(-1).number, '540')
  assert.deepEqual(d.words[0].labels, ['☆'])
  assert.equal(d.words[0].blocks.length, 2)
  assert.match(d.words[0].blocks[0].zh, /【急著趕火車】/)
  assert.equal(
    d.words
      .find((w) => w.word === 'Hook')
      .blocks.filter((b) => b.kind === 'sense').length,
    4,
  )
  assert.deepEqual(
    d.sections.map((s) => s.rows.length),
    [19, 15, 6],
  )
})
test('完整題庫保留 39 組配對和英文標點', () => {
  const { phrases } = parseMaterial(source)
  assert.equal(phrases.length, 39)
  assert.equal(new Set(phrases.map((p) => p.zh)).size, 39)
  assert.ok(phrases.every((p) => p.en))
  assert.deepEqual(phrases[0], { zh: '匆忙之中', en: "in one's haste" })
  assert.deepEqual(phrases[30], {
    zh: '不一定意味著……',
    en: 'not necessarily imply that...',
  })
  assert.deepEqual(phrases.at(-1), {
    zh: '某事即將發生的跡象',
    en: 'an indication that sth is about to happen',
  })
})
test('遮罩和介面文字不能作為答案，空的 Markdown 表格不干擾配對', () => {
  const d = parseMaterial(
    '1. Haste\n中文 → 英文語塊總整理\n中文\t英文語塊\n匆忙之中\t••••••\n欲速則不達\t點擊查看答案\n|   |\n| - |\n從眾心理\n|   |\n| - |\nherd mentality',
  )
  assert.deepEqual(d.phrases, [
    { zh: '匆忙之中', en: '' },
    { zh: '欲速則不達', en: '' },
    { zh: '從眾心理', en: 'herd mentality' },
  ])
})
test('匯入範例和匯出後的 JSON 使用相同資料模型', () => {
  const d = parseMaterial(JSON.stringify(template))
  assert.equal(d.level, 4)
  assert.equal(d.words[0].blocks[0].kind, 'example')
  assert.deepEqual(parseMaterial(JSON.stringify(d)), d)
  assert.throws(
    () => parseMaterial('{"level":4,"words":[{"examples":[]}]}'),
    /word/,
  )
  assert.throws(
    () =>
      parseMaterial('{"level":4,"words":[{"word":"Hi","examples":[{"zh":"嗨"}]}]}'),
    /英文例句/,
  )
})

test('JSON 需要明確的整數 Level，同編號可屬於不同 Level', () => {
  const deck = { title: '本輪教材', words: [{ number: 496, word: 'Haste' }] }
  for (const level of [undefined, null, 0, -1, 4.5, '4']) {
    assert.throws(
      () => parseMaterial(JSON.stringify({ ...deck, level })),
      /level/,
    )
  }
  assert.throws(() => parseMaterial(JSON.stringify(deck.words)), /level/)
  const decks = [3, 4].map((level) =>
    parseMaterial(JSON.stringify({ ...deck, level })),
  )
  assert.deepEqual(decks.map((d) => [d.level, d.words[0].number]), [
    [3, '496'],
    [4, '496'],
  ])
})

test('已保存的教材和純文字可從標題取得 Level，級別不明時保留未指定', () => {
  const words = [{ number: 496, word: 'Haste' }]
  assert.equal(normalizeDeck({ title: 'Level 3｜第一輪', words }).level, 3)
  assert.equal(normalizeDeck({ title: '舊教材', words }).level, null)
  assert.equal(parseMaterial('1. Haste').level, null)
})
