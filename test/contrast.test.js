import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalizeDeck, parseMaterial } from '../src/material.js'
import {
  blankPractice, buildBank, cardKey, filterBank, gradeChoice, importBank,
  makeRound, practiceHistory, reviseQuestion, types, validateBank, weightOf, withoutDeck,
} from '../src/contrast.js'

const data = (file) => readFileSync(new URL('../src/data/' + file, import.meta.url), 'utf8')
const sample = parseMaterial(data('level4-round12.txt'))
const json = data('contrast-example.json')
const fixture = JSON.parse(json)
const target = fixture.words[0]
const first = target.questions[0]
const word = { ...target, meaning: '匆忙', goal: 'recognition', spelling: true, marks: ['星號'] }
const deck = normalizeDeck({ title: 'A', level: 4, words: [word] })
const deckList = [{ id: 'a', data: deck }]
const history = practiceHistory([])
const bank = buildBank(deckList, blankPractice, history)
const q = bank.find((q) => !q.generated)
const wrong = q.options.find((o) => o.text !== q.answer).text
const settings = { order: 'adaptive', feedback: 'instant', weightMarks: true }

test('範例追加到既有字集，外部干擾字不成為字卡，可再次匯入並保留進度', () => {
  const initial = structuredClone(sample)
  const patch = importBank(json, sample, 'sample', blankPractice)
  assert.equal(patch.added, 8)
  assert.equal(patch.links, 5)
  const saved = { ...blankPractice, cards: patch.cards }
  const repeated = importBank(json, sample, 'sample', saved)
  assert.equal(repeated.added, 0)
  assert.equal(repeated.skipped, 13)
  assert.deepEqual(sample, initial)
  assert.deepEqual(repeated.cards, patch.cards)
  const pool = buildBank([{ id: 'sample', data: sample }], saved, history)
  assert.equal(new Set(pool.map((q) => q.type)).size, Object.keys(types).length)
  assert.match(pool.find((q) => q.type === 'cloze').prompt, /____/)
  assert.deepEqual(normalizeDeck(deck), deck)
  assert.equal(deck.words.length, 1)
})

test('追加整批驗證詞條、批次及衝突，錯誤不產生部分寫入', () => {
  const parse = (input) => importBank(JSON.stringify({ mode:'contrast', words:[target], ...input }), sample, 'sample', blankPractice)
  assert.throws(() => parse({ level: 3 }), /Level/)
  assert.throws(() => parse({ deckId: 'other' }), /其他字集/)
  assert.throws(() => parse({ words: [target, {word:'Hasten', number:496}] }), /編號/)
  assert.throws(() => parse({ words: [target, { ...target, questions: [{...first, meaning:'改寫'}] }] }), /已有|已存在/)
  assert.deepEqual(blankPractice.cards, {})
})

test('題目必須有唯一答案、四個不同選項、各自的解釋和核對聲明', () => {
  function validate(change) {
    return normalizeDeck({ level: 4, words: [{ ...word, questions: [{...first, ...change}] }] })
  }
  assert.throws(() => validate({ verified:false }), /verified/)
  assert.throws(() => validate({ answer:'abc' }), /answer/)
  assert.throws(() => validate({ options: first.options.slice(1) }), /四個/)
  assert.throws(() => validate({ options: first.options.map((o, i) =>
    i === 2 ? { ...o, text: first.answer.toUpperCase() + '.' } : o) }), /四個/)
  assert.throws(() => validate({ options:first.options.map((o) => ({...o, reason:'一律排除'})) }), /各自/)
  assert.throws(() => validate({ options:first.options.map((o, i) => i === 2 ? {...o,reason:''}:o) }), /reason/)
  assert.throws(() => validate({ prompt: 'missing blank' }), /____/)
  assert.throws(() => validate({ sentence: 'Example with ' + first.answer }), /sentence/)
  const example = first.prompt.replace(/_{3,}/, first.answer)
  assert.throws(() => validateBank([{...deck.words[0], blocks:[{kind:'example',en:example}]}]), /字卡例句/)
})

test('只使用經核對的關聯，少於三個合格的干擾項就略過自動出題', () => {
  const withPairs = (related) => buildBank([{id:'a',data:{ words:[{...deck.words[0],related}] }}],blankPractice, history)
  const options = target.related.slice(0, 3)
  assert.equal(withPairs(options).length, 2)
  assert.equal(withPairs(options.slice(0, 2)).length, 1)
  assert.equal(withPairs(options.map((p,i)=> i ? p : {...p,verified:false})).length,1)
  assert.equal(withPairs(options.map((p,i)=> i ? p : {...p,meaning:word.meaning})).length,1)
  assert.throws(() => normalizeDeck({words:[{...word,related:[{...options[0],word:word.word}]}]}), /目標字/)
})

test('作答快照、記時、重測、分能力紀錄與誤選關聯可還原', () => {
  const round = makeRound([q], 1, history, settings, 100)
  const store = {...blankPractice,round:{...round,confidence:'low'}}
  const result = gradeChoice(store, wrong, 16100)
  assert.equal(gradeChoice(result, wrong),result)
  const a = result.attempts[0]
  assert.equal(a.ms,16000)
  assert.equal(a.confidence,'low')
  assert.equal(a.choice,wrong)
  assert.equal(a.correct,false)
  assert.equal(a.repeated,false)
  const past = practiceHistory(result.attempts)
  assert.equal(past.skills.size,1)
  assert.equal(past.pairs.get(q.term).get(a.distractor.toLowerCase()),1)
  assert.ok(weightOf(q,past,16100,true)>weightOf(q,history,16100,true))
  const repeat = makeRound([q],1,past,settings,17000)
  assert.notEqual(repeat.items[0].options.findIndex((o)=>o.text===q.answer),a.answerPosition)
  const next = gradeChoice({...result,round:repeat},q.answer,18000)
  assert.equal(next.attempts[1].repeated,true)
  const round2 = makeRound(bank,2,past,{...settings,feedback:'end'})
  assert.equal(gradeChoice({...result,round:round2},round2.items[0].answer).round.pending,false)
  assert.deepEqual(JSON.parse(JSON.stringify(result)),result)
})

test('跨批次同編號隔離，目標和錯題可相交，停用及改題排除失效的分數', () => {
  const store = gradeChoice({...blankPractice,round:makeRound([q],1,history,settings)},wrong)
  const past = practiceHistory(store.attempts)
  const mixed = buildBank([...deckList,{id:'b',data:deck}],store,past)
  const filters = { deckIds:['a','b'], goal:'spelling', level:'4', scope:'wrong' }
  assert.deepEqual(filterBank(mixed,filters,past).map((q)=>q.key),[q.key])
  assert.equal(filterBank(mixed,{...filters,goal:'production'},past).length,0)
  assert.equal(filterBank(mixed,{...filters,deckIds:['b']},past).length,0)
  const disabled = reviseQuestion(store,q,{disabled:true,report:'兩個答案'})
  assert.equal(disabled.round,null)
  assert.equal(practiceHistory(disabled.attempts).skills.size,0)
  const fixed = reviseQuestion(disabled,q,{question:{...first,answer:wrong},disabled:false})
  assert.equal(buildBank(deckList,fixed,history).find((item)=>item.key===q.key).answer,wrong)
  assert.deepEqual(withoutDeck(fixed,'a'),blankPractice)
  const recent = { [cardKey('b',0)]:Date.now() }
  assert.equal(filterBank(mixed,{deckIds:['b'],scope:'recent',recent},history).length,2)
})

test('混合測驗移除一批時保留其他批的答題順序和解析', () => {
  const other = { ...q, deckId: 'b', key: 'second' }
  const round = makeRound([q], 1, history, settings, 100)
  round.items.push({ ...round.items[0], ...other, word: other.word.word })
  const graded = gradeChoice({ ...blankPractice, round }, wrong, 500)
  const firstRemoved = withoutDeck(graded, 'a')
  assert.equal(firstRemoved.round.pending, false)
  assert.deepEqual(firstRemoved.round.results, [])
  assert.equal(firstRemoved.round.items[0].key, other.key)
  assert.equal(gradeChoice(firstRemoved, other.answer).attempts[0].correct, true)
  const lastRemoved = withoutDeck(graded, 'b')
  assert.equal(lastRemoved.round.pending, true)
  assert.equal(lastRemoved.round.items[0].key, lastRemoved.round.results[0].key)
})

test('適性重測優先換情境，慢答、低信心與久未複習各自加權', () => {
  const alternate = { ...q, key: 'variant', prompt: 'Another context' }
  const now = Date.now()
  const a = gradeChoice({ ...blankPractice, round: makeRound([q], 1, history, settings, now) },
    q.answer, now + 300).attempts[0]
  const past = practiceHistory([a])
  const retry = makeRound([q, alternate], 1, past, settings)
  assert.equal(retry.items[0].key, alternate.key)
  for (const change of [{ ms: 20000 }, { confidence: 'low' }, { at: now - 28 * 86400000 }]) {
    const weighted = practiceHistory([{ ...a, ...change }])
    assert.ok(weightOf(q, weighted, now, false) > weightOf(q, past, now, false))
  }
})
