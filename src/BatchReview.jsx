import { memo, useMemo, useState } from 'react'
import { ChevronDown, Play, Square } from 'lucide-react'
import { loadQuiz } from './library.js'
import { abilities, countedPasses, matchesGoal, planSpeech, questionsFor, scopes, skillQuizKey } from './goals.js'

const content = {
  word: '英文單字',
  meaning: '中文詞義',
  en: '英文例句',
  zh: '例句翻譯',
  chunks: '英文語塊',
}

const BatchProgress = memo(function BatchProgress({ deck, id, reviewed }) {
  const results = ['recognition', 'production', 'spelling'].map((skill) => {
    const questions = questionsFor(deck, skill)
    const { history } = loadQuiz(skillQuizKey(id, skill), questions.length)
    return { skill, total: questions.length, passed: countedPasses(questions, history) }
  })
  return (
    <section className="batch-progress" aria-label="本批學習進度">
      <h3>{deck.batch || deck.title}{deck.range && ' · ' + deck.range}</h3>
      <p>
        {deck.scanCount && '原始掃描 ' + deck.scanCount + ' 字 · '}
        已匯入 {deck.words.length} 字 · 已複習 {reviewed} 字
      </p>
      <dl className="quiz-metrics">
        {results.map(({ skill, total, passed }) => (
          <div key={skill}>
            <dt>{abilities[skill]}通過</dt>
            <dd>{total ? passed + ' / ' + total : '—'}</dd>
          </div>
        ))}
      </dl>
      <p className="helper">辨識涵蓋全部單字，輸出和拼字只計指定字。各項以最近一次自評為準。</p>
    </section>
  )
})

export function BatchReview({ deck, id, progress, audio, go }) {
  const [scope, setScope] = useState('all')
  const [selected, setSelected] = useState(['word', 'en'])
  const reviewed = useMemo(() => new Set(progress.reviewed), [progress.reviewed])
  const rows = useMemo(() => deck.words
    .map((word, index) => ({ word, index }))
    .filter(({ word, index }) => scope === 'unread'
      ? !reviewed.has(index)
      : matchesGoal(word, scope)), [deck.words, reviewed, scope])
  const lines = useMemo(
    () => planSpeech(rows.map((row) => row.word), selected),
    [rows, selected],
  )
  const { sequence } = audio
  function toggle(key) {
    audio.stop()
    setSelected(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key])
  }
  return (
    <>
      <BatchProgress deck={deck} id={id} reviewed={reviewed.size} />
      <section className="batch-reader" aria-label="本批連續朗讀">
        <label>
          複習與朗讀範圍
          <select
            className="text-field"
            value={scope}
            onChange={(event) => {
              audio.stop()
              setScope(event.target.value)
            }}
          >
            {Object.entries(scopes).map(([key, name]) => (
              <option key={key} value={key}>{name}（{deck.words.filter((w) => matchesGoal(w, key)).length}）</option>
            ))}
            <option value="unread">尚未複習（{deck.words.length - reviewed.size}）</option>
          </select>
        </label>
        <fieldset>
          <legend>朗讀內容</legend>
          {Object.entries(content).map(([key, label]) => (
            <label key={key}>
              <input type="checkbox" checked={selected.includes(key)} onChange={() => toggle(key)} />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="batch-play">
          <button
            className="primary"
            disabled={!audio.supported || !lines.length}
            onClick={() => sequence ? audio.stop() : audio.playSequence(lines)}
          >
            {sequence ? <Square size={16} /> : <Play size={16} />}
            {sequence ? '停止朗讀' : '連續朗讀'}
          </button>
          <span className="helper" role="status">
            {sequence ? sequence.position + ' / ' + sequence.total + ' · ' + sequence.line.text
              : lines.length ? rows.length + ' 字 · ' + lines.length + ' 段'
              : '目前範圍沒有選定的朗讀內容。'}
          </span>
        </div>
      </section>
      <details className="summary-group batch-list">
        <summary>
          本批單字 · {scopes[scope] ?? '尚未複習'}（{rows.length}）
          <ChevronDown size={17} />
        </summary>
        {rows.map(({ word, index }) => (
          <button className="summary-row" key={index} onClick={() => go(index)}>
            <b lang="en">{word.number}. {word.word}</b>
            <span>{word.meaning.replace(/[【】]/g, '')}{reviewed.has(index) && ' ✓'}</span>
          </button>
        ))}
      </details>
    </>
  )
}
