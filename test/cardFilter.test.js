import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardMarks, filterCards } from '../src/cardFilter.js'

test('同一字集依記號取聯集，保留原順序與筆記和收藏用的索引', () => {
  const words = [
    { number: 7, marks: ['圈英文', '底線'] },
    { number: 11, spelling: true },
    { number: 40, marks: ['底線'] },
    { number: 49, marks: ['圈英文', '三角形'] },
  ]
  const rows = filterCards(words, ['圈英文', '底線'])
  assert.deepEqual(rows.map((row) => row.index), [0, 2, 3])
  assert.equal(rows[1].word, words[2])
  assert.deepEqual(filterCards(words, []).map(({ index }) => index), [0, 1, 2, 3])
})

test('舊教材標籤可與紙本記號併用，星號只計一次', () => {
  const word = { labels: ['☆', '【重點字】', '【易混字】'], marks: ['星號'] }
  assert.deepEqual(cardMarks(word), ['星號', '易混字'])
  assert.equal(filterCards([word], ['易混字']).length, 1)
  assert.equal(filterCards([{ labels: ['★'] }], ['星號']).length, 1)
})
