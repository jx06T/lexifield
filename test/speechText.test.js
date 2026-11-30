import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareSpeechText } from '../src/speechText.js'

test('朗讀會展開單獨的 sth 和 sb，保留標點與所有格', () => {
  assert.equal(
    prepareSpeechText('SB’s reaction to sth, sb/sth.'),
    'somebody’s reaction to something, somebody/something.',
  )
})

test('朗讀保留一般字詞中的相同字母組合', () => {
  const original = 'firsthand, adsb, sth2, sb_tag, sbé'
  assert.equal(prepareSpeechText(original), original)
})
