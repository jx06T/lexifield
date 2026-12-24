import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardMarks, filterCards, nextAfterReview } from '../src/cardFilter.js'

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

test('複習狀態與記號獨立，複選後只取符合狀態的原字卡', () => {
  const words = [
    { marks: ['星號'] }, {}, { labels: ['☆'] }, { marks: ['底線', '星號'] }, {},
  ]
  const done = new Set([0, 4])
  const indices = (marks, status) =>
    filterCards(words, marks, status, done).map((row) => row.index)
  assert.deepEqual(indices(['星號', '底線'], 'unreviewed'), [2, 3])
  assert.deepEqual(indices(['星號'], 'reviewed'), [0])
  assert.deepEqual(indices(['底線'], 'reviewed'), [])
  assert.deepEqual(indices([], 'unreviewed'), [1, 2, 3])
  assert.deepEqual(indices([], 'reviewed'), [0, 4])
  assert.deepEqual(indices([], 'all'), [0, 1, 2, 3, 4])
  assert.equal(filterCards(words, [], 'unreviewed').length, words.length)
})

test('改變狀態後跳到下一個符合的原索引，最後一張回到前面剩下的卡', () => {
  const cards = [{ index: 1 }, { index: 5 }, { index: 7 }]
  assert.equal(nextAfterReview(cards, 1), 5)
  assert.equal(nextAfterReview(cards, 5), 7)
  assert.equal(nextAfterReview(cards, 7), 1)
  assert.equal(nextAfterReview([{ index: 7 }], 7), 7)
})
