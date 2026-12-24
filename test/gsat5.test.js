import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeDeck, parseMaterial, template } from '../src/material.js'
import { createPrompt } from '../src/prompt.js'
import {
  countedPasses,
  hasGoals,
  matchesGoal,
  planSpeech,
  questionsFor,
  skillQuizKey,
  wordChunks,
} from '../src/goals.js'

const readData = (file) => readFileSync(new URL('../src/data/' + file, import.meta.url), 'utf8')
const sample = JSON.parse(readData('gsat5-example.json'))
const deck = parseMaterial(JSON.stringify(sample))

test('五級提示詞和完整範例可獨立使用，原提示詞保留原補充', () => {
  const five = createPrompt(readData('gsat5-prompt.md'))
  const original = createPrompt(readData('master-prompt.md'))
  assert.match(five.compose('補充本批教材'), /補充本批教材/)
  assert.doesNotMatch(original.compose(original.defaultSupplement), /補充本批教材|gsat5/)
  assert.match(five.compose(''), /recognition.*production/)
  assert.equal(deck.mode, 'gsat5')
  assert.equal(deck.scanCount, 120)
  assert.equal(deck.words.length, 4)
  assert.deepEqual(deck.words.map((w) => w.number), ['7', '36', '89', '115'])
  assert.deepEqual(normalizeDeck(deck), deck)
  assert.deepEqual(parseMaterial(JSON.stringify(deck)), deck)
  assert.equal(new Set(deck.words.flatMap((w) => w.marks)).size, 8)
})

test('即使是 Level 5 也沿用原字集流程，舊格式可按需補欄位', () => {
  const legacy = { ...template, level: 5 }
  const saved = normalizeDeck(legacy)
  assert.equal(hasGoals(saved), false)
  assert.equal(hasGoals(parseMaterial('Level 5｜第一輪\n7. Haste（n.）匆忙')), false)
  assert.equal(saved.words[0].goal, undefined)
  assert.deepEqual(normalizeDeck(saved), saved)
  assert.equal(parseMaterial(JSON.stringify(legacy), 'gsat5').mode, 'gsat5')
  const extended = normalizeDeck({
    ...legacy, words: [{ ...legacy.words[0], spelling: true }, legacy.words[1]],
  })
  assert.equal(hasGoals(extended), true)
  assert.equal(extended.words[1].goal, undefined)
  assert.equal(matchesGoal(extended.words[1], 'recognition'), true)
  assert.equal(questionsFor(extended, 'spelling').length, 1)
  assert.deepEqual(extended.phrases, saved.phrases)
})

test('學習目標和拼字獨立，星號可篩選，延伸內容不進入題庫', () => {
  const indices = (skill) => questionsFor(deck, skill).map((q) => q.index)
  assert.deepEqual(indices('recognition'), [0, 1, 2, 3])
  assert.deepEqual(indices('production'), [0, 3])
  assert.deepEqual(indices('spelling'), [0, 2])
  assert.deepEqual(deck.words.filter((w) => matchesGoal(w, 'important')).map((w) => w.number), ['7', '115'])
  const chunks = questionsFor(deck, 'chunk')
  assert.equal(chunks.length, 3)
  assert.equal(chunks[1].context, 'The committee finally ＿＿＿.')
  assert.equal(chunks[1].en, 'reached a consensus')
  assert.equal(chunks[1].zh, '達成共識')
  assert.doesNotMatch(JSON.stringify(chunks), /consent|冷門義|圈英文/)
  assert.equal(countedPasses(chunks, { 0: { lastCorrect: true }, 1: { lastCorrect: true } }), 1)
  assert.equal(countedPasses(chunks, { 0: { lastCorrect: false } }), 0)
  assert.notEqual(skillQuizKey('a', 'spelling'), skillQuizKey('a', 'production'))
  assert.notEqual(skillQuizKey('a', 'spelling'), skillQuizKey('b', 'spelling'))
})

test('圈 cold 的指定義項有獨立例句與雙語語塊，朗讀只包含所選核心內容', () => {
  const word = deck.words[1]
  assert.match(word.markNote, /cold.*稱呼/)
  assert.deepEqual(wordChunks(word)[2], { en: 'address him as Professor Lee', zh: '稱呼他為李教授' })
  assert.equal(word.blocks.filter((b) => b.kind === 'example').length, 3)
  const lines = planSpeech([word], ['word', 'meaning', 'en', 'zh', 'chunks'])
  assert.equal(lines.filter((l) => l.lang === 'zh-TW').length, 4)
  assert.doesNotMatch(JSON.stringify(lines), /【|】|deal with|圈中文|手寫註記|冷門義/)
  assert.deepEqual(planSpeech([word], ['chunks']).map((l) => l.text), [
    'address the issue', 'gave a short address', 'address him as Professor Lee',
  ])
  assert.deepEqual(planSpeech([word], []), [])
  assert.equal(questionsFor(deck, 'recognition')[1].zh, word.meaning)
})

test('舊式 highlights 搭配中文【】仍可匯入為雙語語塊', () => {
  const example = sample.words[2].examples[0]
  const { chunks, ...legacy } = example
  const old = { ...sample.words[2], chunks: [], examples: [{ ...legacy, highlights: [chunks[0].en] }] }
  const [word] = normalizeDeck({ ...sample, words: [old] }).words
  assert.deepEqual(wordChunks(word), chunks)
})

test('檢查五級模式、掃描數、來源編號、學習目標與雙語語塊', () => {
  const card = sample.words[0]
  const parse = (changes) => parseMaterial(JSON.stringify({ ...sample, ...changes }))
  const withCard = (changes) => parse({ words: [{ ...card, ...changes }] })
  assert.throws(() => parse({ level: 4 }), /level/)
  assert.throws(() => parse({ scanCount: 3 }), /scanCount/)
  assert.throws(() => parse({ words: [card, { ...card, number: '007' }] }), /number/)
  assert.throws(() => withCard({ goal: 'spelling' }), /goal/)
  assert.throws(() => withCard({ spelling: 'true' }), /spelling/)
  assert.throws(() => withCard({ meaning: '  ' }), /meaning/)
  assert.throws(() => withCard({ marks: '星號' }), /marks/)
  assert.throws(() => withCard({ chunks: [{ en: 'consensus' }] }), /chunks/)
  const example = card.examples[0]
  for (const pair of [
    { en: 'reach a consensus', zh: '達成共識' },
    { en: 'reached a consensus', zh: '取得共識' },
  ]) {
    assert.throws(() => withCard({ examples: [{ ...example, chunks: [pair] }] }), /找不到語塊/)
  }
  assert.equal(withCard({ spelling: undefined, marks: ['底線'] }).words[0].spelling, true)
})
