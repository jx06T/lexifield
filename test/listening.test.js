import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { adjacentCueTimes, cueAt, cueIndexAt, formatTranscriptSpacing, searchRecordings } from '../src/listening.js'

const recordings = JSON.parse(
  readFileSync(new URL('../src/data/level5-listening.json', import.meta.url), 'utf8'),
)

test('搜尋詞彙時可辨識拼讀字母，避免把單字的一部分當成完整命中', () => {
  const track = { cues: [[1, 2, 'education'], [3, 4, 'C-A-T'], [5, 6, 'cat']] }
  const matches = searchRecordings([track], 'CAT')
  assert.deepEqual(matches.map(({ time }) => time), [3])
})

test('有編號時間戳時精確定位，只有錄音區間時保留提示，跳號不猜測', () => {
  const [exact] = searchRecordings(recordings, '#932')
  assert.equal(exact.type, 'number')
  assert.equal(exact.track.high, 935)
  assert.equal(exact.time, 44.02)

  const [range] = searchRecordings(recordings, '450')
  assert.equal(range.type, 'range')
  assert.equal(range.time, 0)
  assert.deepEqual(searchRecordings(recordings, '300'), [])
})

test('字幕在對應時間顯示，錄音的靜音間隔不延續舊字幕', () => {
  const cues = [[1, 3, 'first'], [5, 8, 'second']]
  assert.equal(cueAt(cues, 2), 'first')
  assert.equal(cueAt(cues, 3), '')
  assert.equal(cueAt(cues, 5), 'second')
})

test('逐句字幕的追蹤位置在短暫靜音時保留最近一句', () => {
  const cues = [[1, 3, 'first'], [5, 8, 'second']]
  assert.equal(cueIndexAt(cues, 0), -1)
  assert.equal(cueIndexAt(cues, 2), 0)
  assert.equal(cueIndexAt(cues, 4), 0)
  assert.equal(cueIndexAt(cues, 5), 1)
})

test('上下一句從目前字幕定位，在靜音間隔和錄音兩端也會找到正確字幕', () => {
  const cues = [[1, 3, 'first'], [5, 8, 'second'], [8, 10, 'third']]
  assert.deepEqual(adjacentCueTimes(cues, 0), { previous: null, next: 1 })
  assert.deepEqual(adjacentCueTimes(cues, 2), { previous: null, next: 5 })
  assert.deepEqual(adjacentCueTimes(cues, 4), { previous: 1, next: 5 })
  assert.deepEqual(adjacentCueTimes(cues, 4.999), { previous: 1, next: 8 })
  assert.deepEqual(adjacentCueTimes(cues, 6), { previous: 1, next: 8 })
  assert.deepEqual(adjacentCueTimes(cues, 10), { previous: 8, next: null })
})

test('字幕校正後保留時間戳，英文拼字及繁體詞義都可以搜尋', () => {
  const track = recordings.find((recording) => recording.id === '255-155')
  assert.equal(cueAt(track.cues, 1798.67), '所以 Stimulate 當動詞')
  assert.ok(searchRecordings(recordings, 'diaper').some(({ track }) => track.high === 150))
  assert.ok(searchRecordings(recordings, 'dialect').some(({ track }) => track.high === 830))
  assert.ok(searchRecordings(recordings, '動物').some(({ track }) => track.high === 399))
})

test('中英文及數字的交界會補空格，搜尋時接受有空格或無空格的寫法', () => {
  const original = '第255個Stimulate是動詞，拼法S-T-I-M-U-L-A-T-E'
  const formatted = '第 255 個 Stimulate 是動詞，拼法 S-T-I-M-U-L-A-T-E'
  assert.equal(formatTranscriptSpacing(original), formatted)
  assert.equal(formatTranscriptSpacing(formatted), formatted)
  const tracks = [{ cues: [[1, 3, original]] }]
  assert.equal(searchRecordings(tracks, 'Stimulate是動詞')[0].text, formatted)
  assert.equal(searchRecordings(tracks, 'Stimulate 是動詞')[0].text, formatted)
})
