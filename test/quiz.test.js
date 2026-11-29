import assert from 'node:assert/strict'
import test from 'node:test'
import { recordQuizAnswer, restoreQuiz } from '../src/quiz.js'

test('舊測驗進度可納入累計紀錄，重複載入時只計入一次', () => {
  const legacy = { round: [2, 0, 1], results: [true, false], seen: true, draft: 'answer' }
  const restored = restoreQuiz(legacy, 3)
  assert.deepEqual(restored.history, {
    0: { correct: 0, wrong: 1, lastCorrect: false },
    2: { correct: 1, wrong: 0, lastCorrect: true },
  })
  assert.deepEqual(restoreQuiz(restored, 3), restored)
  assert.equal(restored.draft, 'answer')
  assert.equal(restored.round[restored.results.length], 1)
})

test('部分測驗只統計已自評題目，重做會更新該題的最近結果', () => {
  const initial = { ...restoreQuiz(null, 3), round: [1, 2], roundId: 'first' }
  assert.equal(recordQuizAnswer(initial, true), initial)

  const graded = recordQuizAnswer({ ...initial, seen: true }, false)
  assert.deepEqual(graded.results, [false])
  assert.deepEqual(graded.history, {
    1: { correct: 0, wrong: 1, lastCorrect: false },
  })
  const nextRound = { ...graded, round: [1], results: [], roundId: 'retry' }
  const retried = recordQuizAnswer({ ...nextRound, seen: true }, true)
  assert.deepEqual(retried.history, {
    1: { correct: 1, wrong: 1, lastCorrect: true },
  })
  assert.equal(recordQuizAnswer(retried, false), retried)
  assert.deepEqual(restoreQuiz({ ...retried, paused: true }, 3).history, retried.history)
})
