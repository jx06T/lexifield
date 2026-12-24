import assert from 'node:assert/strict'
import test from 'node:test'
import { cardWarmupSeconds, createSpeechWarmup, usesParallelWarmup } from '../src/speechWarmup.js'

test('既有的 0.1 秒使用同步暖機，仍可明確選擇先暖機', () => {
  assert.equal(usesParallelWarmup({ warmupSeconds: 0.1 }), true)
  assert.equal(usesParallelWarmup({ warmupSeconds: 0.1, warmupMode: 'before' }), false)
  assert.equal(usesParallelWarmup({ warmupSeconds: 1 }), false)
  assert.equal(usesParallelWarmup({ warmupSeconds: 0 }), false)
})

function mockAudio(t) {
  let now = 0
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(performance, 'now', () => now)

  function tick(milliseconds) {
    now += milliseconds
    t.mock.timers.tick(milliseconds)
  }

  const contexts = []
  class AudioContext {
    state = 'suspended'
    currentTime = 0
    destination = {}

    constructor() {
      contexts.push(this)
    }

    createOscillator() {
      return { frequency: {}, connect() {}, disconnect() {}, start() {}, stop() {} }
    }

    createGain() {
      return {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
        connect() {},
        disconnect() {},
      }
    }

    resume() {
      return new Promise(() => {})
    }

    async suspend() {
      this.state = 'suspended'
    }

    async close() {
      this.state = 'closed'
    }
  }

  globalThis.window = { AudioContext }
  globalThis.document = { hidden: false }
  const warmup = createSpeechWarmup()
  t.after(() => {
    warmup.reset()
    delete globalThis.window
    delete globalThis.document
  })
  return { contexts, tick, warmup }
}

test('暖機跟著點擊計時，連續朗讀共用輸出，閒置後釋放', (t) => {
  const { contexts, tick, warmup } = mockAudio(t)

  const speak = t.mock.fn()
  assert.equal(warmup.start(0.1, speak), true)
  tick(99)
  assert.equal(speak.mock.callCount(), 0)
  tick(1)
  assert.equal(speak.mock.callCount(), 1)

  contexts[0].state = 'running'
  warmup.end()
  assert.equal(warmup.start(0.1, speak), false)
  assert.equal(contexts.length, 1)

  warmup.end()
  tick(8000)
  assert.equal(contexts[0].state, 'closed')
  assert.equal(warmup.start(0.1, speak), true)
  warmup.end()
  tick(100)
  assert.equal(speak.mock.callCount(), 1)
  assert.equal(contexts[1].state, 'closed')

  assert.equal(warmup.start(0.1), false)
  assert.equal(contexts.length, 3)
  warmup.end()
  assert.equal(contexts[2].state, 'closed')
})

test('換卡先暖機，點朗讀只等剩餘時間，閒置後恢復暖機', (t) => {
  const { contexts, tick, warmup } = mockAudio(t)
  const speak = t.mock.fn()

  assert.equal(warmup.start(cardWarmupSeconds, undefined, true), false)
  contexts[0].state = 'running'
  tick(150)
  assert.equal(speak.mock.callCount(), 0)
  assert.equal(warmup.start(cardWarmupSeconds, speak, true), true)
  tick(50)
  assert.equal(speak.mock.callCount(), 1)
  assert.equal(contexts.length, 1)

  warmup.end()
  assert.equal(warmup.start(cardWarmupSeconds, speak, true), false)
  warmup.end()
  tick(8000)
  assert.equal(contexts[0].state, 'suspended')
  assert.equal(warmup.start(cardWarmupSeconds, speak, true), true)
  tick(200)
  assert.equal(speak.mock.callCount(), 2)
  assert.equal(contexts.length, 1)
})
