import { useEffect, useRef, useState } from 'react'
import { Check, Eye, GraduationCap, RotateCcw } from 'lucide-react'
import { loadQuiz, prefix, read } from './library.js'
import { recordQuizAnswer, restoreQuiz } from './quiz.js'
import { Listen } from './Speech.jsx'
import { ContrastQuiz } from './ContrastQuiz.jsx'
import { abilities, hasGoals, matchesGoal, questionsFor, scopes, skillQuizKey } from './goals.js'

function QuizStats({ questions, history, recognition }) {
  const practiced = questions.filter((_, index) => history[index])
  let correct = 0
  let wrong = 0
  for (const record of Object.values(history)) {
    correct += record.correct
    wrong += record.wrong
  }
  const attempts = correct + wrong
  return (
    <section className="quiz-stats" aria-label="累計作答統計">
      <div className="quiz-stats-title">
        <h3>累計作答</h3>
        <p className="helper">已練 {practiced.length} / {questions.length} 題</p>
      </div>
      <dl className="quiz-metrics">
        <div><dt>答對</dt><dd>{correct}</dd></div>
        <div><dt>答錯</dt><dd>{wrong}</dd></div>
        <div>
          <dt>正確率</dt>
          <dd>{attempts ? `${Math.round((100 * correct) / attempts)}%` : '—'}</dd>
        </div>
      </dl>
      {attempts > 0 && (
        <details className="quiz-records">
          <summary>各題紀錄</summary>
          <ul>
            {questions.map((question, index) => {
              const record = history[index]
              if (!record) return null
              return (
                <li key={index}>
                  <span>{recognition ? question.en : question.zh}</span>
                  <small>對 {record.correct} · 錯 {record.wrong}</small>
                  {!record.lastCorrect && <small className="quiz-missed">上次答錯</small>}
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </section>
  )
}

const instructions = {
  recognition: '看英文，回想核心詞義',
  production: '看中文，回想英文',
  spelling: '看詞義，拼出單字',
  chunk: '依中文提示回想英文語塊',
}

export function Quiz(props) {
  const { deck, id, persist, audio } = props
  const [contrast, setContrast] = useState(() => props.practice.round?.owner === id &&
    !props.practice.round.paused)
  const targeted = hasGoals(deck)
  const includeOriginal = deck.mode !== 'gsat5' || deck.phrases.some((p) => p.en)
  const [skill, setSkill] = useState(() => {
    if (!targeted) return 'original'
    try {
      const saved = read('quizSkill.' + id, '')
      if (Object.hasOwn(abilities, saved) || (includeOriginal && saved === 'original')) return saved
    } catch {
      // Fall back to this deck's default ability.
    }
    return deck.mode === 'gsat5' ? 'recognition' : 'original'
  })
  return (
    <section className="workspace-page quiz-page">
      <div className="exam-tabs" role="group" aria-label="作答方式">
        {['回想與拼字', '四選一辨析'].map((label, i) => (
          <button key={label} aria-pressed={contrast === Boolean(i)} onClick={() => {
            audio.stop()
            if (contrast && !i) props.pausePractice()
            setContrast(Boolean(i))
          }}>{label}</button>
        ))}
      </div>
      {contrast ? <ContrastQuiz {...props} /> : <>
      {targeted && (
        <label className="ability-select">
          測驗能力
          <select
            className="text-field"
            value={skill}
            onChange={(event) => {
              audio.stop()
              setSkill(event.target.value)
              persist('quizSkill.' + id, event.target.value)
            }}
          >
            {Object.entries(abilities).map(([key, label]) => (
              <option key={key} value={key}>{label}（{questionsFor(deck, key).length} 題）</option>
            ))}
            {includeOriginal && <option value="original">原有回想測驗</option>}
          </select>
        </label>
      )}
      <QuizSession key={skill} {...props} skill={skill} />
      </>}
    </section>
  )
}

function QuizSession({ deck, id, audio, persist, skill }) {
  const original = skill === 'original'
  const recognition = skill === 'recognition'
  const phraseQuestions = deck.phrases.filter((phrase) => phrase.en)
  const [questions] = useState(() => {
    if (!original) return questionsFor(deck, skill)
    if (phraseQuestions.length) return phraseQuestions
    return deck.words
      .filter((word) => word.meaning)
      .map((word) => ({ zh: word.meaning, en: word.word }))
  })
  const storageKey = original ? 'quiz.' + id : skillQuizKey(id, skill)
  const questionCount = questions.length
  const [session, setSession] = useState(() => loadQuiz(storageKey, questionCount))
  const [scope, setScope] = useState('all')
  const [goal, setGoal] = useState('all')
  const [count, setCount] = useState(() => String(Math.min(10, questionCount)))
  const unsaved = useRef(false)
  const { round, results, paused, seen, draft, history } = session
  const current = questions[round?.[results.length]]
  function inScope(filter) {
    return questions.map((_, index) => index).filter((index) =>
      filter === 'all' || matchesGoal(deck.words[questions[index].index], filter),
    )
  }
  const indices = inScope(goal)
  const unanswered = indices.filter((index) => !history[index])
  const wrong = indices.filter((index) => history[index]?.lastCorrect === false)
  const attempts = (index) => history[index].correct + history[index].wrong
  const practiced = indices
    .filter((index) => history[index])
    .sort((a, b) => attempts(a) - attempts(b))
  const pools = {
    all: [...unanswered, ...practiced],
    unanswered,
    wrong,
  }
  const pool = pools[scope]
  const missingAnswers = original ? deck.phrases.length - phraseQuestions.length : 0

  useEffect(() => {
    function sync(event) {
      if (event.key === prefix + storageKey && !unsaved.current)
        setSession(loadQuiz(storageKey, questionCount))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [storageKey, questionCount])

  function update(change, starting = false) {
    // Other tabs share the active round; an out-of-date tab must not grade the next question.
    let latest = session
    if (!unsaved.current) {
      try {
        latest = restoreQuiz(read(storageKey, null), questionCount)
      } catch {
        // Keep the in-memory round available if the browser blocks storage.
      }
    }
    if (
      !starting &&
      (latest.roundId !== session.roundId ||
        latest.results.length !== results.length)
    ) {
      setSession(latest)
      return
    }
    const next = change(latest)
    if (next === latest) return
    unsaved.current = !persist(storageKey, next)
    setSession(next)
  }

  function start(items) {
    if (!items.length) return
    audio.stop()
    update(
      (latest) => ({
        ...latest,
        round: items,
        roundId:
          globalThis.crypto?.randomUUID?.() ||
          String(Date.now()) + '-' + Math.random(),
        results: [],
        paused: false,
        draft: '',
        seen: false,
      }),
      true,
    )
  }

  function grade(correct) {
    audio.stop()
    update((latest) => recordQuizAnswer(latest, correct))
  }

  function openSetup() {
    audio.stop()
    if (!pool.length) {
      setScope('all')
      setCount(String(Math.min(10, indices.length)))
    } else if (Number(count) > pool.length) {
      setCount(String(pool.length))
    }
    update((latest) => ({ ...latest, paused: true }))
  }

  const setup = paused || !round
  return (
    <>
      <div className="page-heading">
        <GraduationCap />
        <h2>{original
          ? (phraseQuestions.length ? '語塊回想測驗' : '單字回想測驗')
          : abilities[skill] + '測驗'}</h2>
      </div>

      {setup ? (
        <div className="quiz-content quiz-planner">
          {current && (
            <button
              className="secondary"
              onClick={() => update((latest) => ({ ...latest, paused: false }))}
            >
              繼續第 {results.length + 1} / {round.length} 題
            </button>
          )}
          {questionCount > 0 ? (
            <form
              className="quiz-setup"
              onSubmit={(event) => {
                event.preventDefault()
                const size = Number(count)
                if (Number.isInteger(size) && size > 0 && size <= pool.length)
                  start(pool.slice(0, size))
              }}
            >
              <h3>{instructions[skill] ?? instructions.production}</h3>
              <p className="helper">核對答案後，用「記住了」或「再練習」記下答對或答錯。</p>
              {!original && (
                <label>
                  學習目標
                  <select
                    className="text-field"
                    value={goal}
                    onChange={(event) => {
                      const next = event.target.value
                      setGoal(next)
                      setScope('all')
                      setCount(String(Math.min(10, inScope(next).length)))
                    }}
                  >
                    {Object.entries(scopes).map(([key, label]) => (
                      <option key={key} value={key}>{label}（{inScope(key).length} 題）</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="quiz-options">
                <label>
                  題目範圍
                  <select
                    className="text-field"
                    value={scope}
                    onChange={(event) => {
                      const next = event.target.value
                      setScope(next)
                      setCount(String(Math.min(10, pools[next].length)))
                    }}
                  >
                    <option value="all">全部題庫（{indices.length}）</option>
                    <option value="unanswered" disabled={!unanswered.length}>
                      尚未作答（{unanswered.length}）
                    </option>
                    <option value="wrong" disabled={!wrong.length}>
                      上次答錯（{wrong.length}）
                    </option>
                  </select>
                </label>
                <label>
                  這輪題數
                  <input
                    className="text-field"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max={pool.length}
                    step="1"
                    required
                    disabled={!pool.length}
                    value={count}
                    onChange={(event) => setCount(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setCount(String(pool.length))}
                  disabled={!pool.length}
                >
                  全選
                </button>
              </div>
              {scope === 'all' && unanswered.length > 0 && (
                <p className="helper">優先練習尚未作答的題目。</p>
              )}
              {!pool.length && <p className="helper">這個範圍目前沒有可練習的題目。</p>}
              {current && (
                <p className="helper">開始新一輪會取代未完成的測驗進度，累計作答紀錄會保留。</p>
              )}
              <button className="primary" disabled={!pool.length}>
                {current ? '開始新一輪' : '開始測驗'}
              </button>
            </form>
          ) : (
            <p>{original ? '請匯入含有中英文語塊或單字詞義的教材。' :
              '本批沒有符合這項能力的題目，請切換測驗能力。'}</p>
          )}
          {missingAnswers > 0 && (
            <p className="helper">有 {missingAnswers} 組語塊缺少英文答案，已略過。</p>
          )}
          {questionCount > 0 && (
            <QuizStats questions={questions} history={history} recognition={recognition} />
          )}
        </div>
      ) : current ? (
        <div className="quiz-content">
          <div className="quiz-step">
            <div className="quiz-count">第 {results.length + 1} / {round.length} 題</div>
            <button className="secondary" onClick={openSetup}>暫停測驗</button>
          </div>
          <progress value={results.length} max={round.length} aria-label="測驗進度" />
          <h3>{recognition ? current.en : current.zh}</h3>
          {current.context && <p lang="en" className="quiz-context">{current.context}</p>}
          {recognition && <Listen audio={audio} text={current.en} />}
          {skill === 'spelling' && (
            <button className="secondary" onClick={() => audio.speak(current.en)}>
              {audio.playing === current.en ? '停止朗讀' : '聽發音'}
            </button>
          )}
          <input
            className="text-field"
            placeholder={recognition ? '輸入中文，或在心中作答' : '輸入英文，或在心中作答'}
            autoComplete="off"
            spellCheck={skill === 'spelling' ? false : undefined}
            autoCorrect={skill === 'spelling' ? 'off' : undefined}
            autoCapitalize={skill === 'spelling' ? 'none' : undefined}
            aria-label="我的答案"
            value={draft}
            disabled={seen}
            onChange={(event) => {
              const value = event.target.value
              update((latest) => latest.seen ? latest : { ...latest, draft: value })
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing)
                update((latest) => ({ ...latest, seen: true }))
            }}
          />
          {seen ? (
            <>
              <div className="answer">
                <span>教材答案</span>
                <div>
                  {recognition ? current.zh : current.en}
                  {!recognition && <Listen audio={audio} text={current.en} />}
                </div>
                {skill === 'spelling' && draft.trim() && (
                  <p role="status" className="helper">
                    {draft.trim().toLowerCase() === current.en.toLowerCase()
                      ? '拼字相符'
                      : '拼字有差異，請對照教材答案。'}
                  </p>
                )}
              </div>
              <div className="actions">
                <button className="secondary" onClick={() => grade(false)}>
                  <RotateCcw size={16} />
                  再練習
                </button>
                <button className="primary" onClick={() => grade(true)}>
                  <Check size={16} />
                  記住了
                </button>
              </div>
            </>
          ) : (
            <button
              className="primary"
              onClick={() => update((latest) => ({ ...latest, seen: true }))}
            >
              <Eye size={17} />
              揭曉答案
            </button>
          )}
        </div>
      ) : (
        <div className="quiz-content">
          <h3>完成本次測驗</h3>
          <p>已記住 {results.filter(Boolean).length} / {round.length} 題</p>
          <div className="actions">
            {results.includes(false) && (
              <button
                className="primary"
                onClick={() => start(round.filter((_, index) => !results[index]))}
              >
                重練未熟題目
              </button>
            )}
            <button className="secondary" onClick={openSetup}>設定下一輪</button>
          </div>
          <QuizStats questions={questions} history={history} recognition={recognition} />
        </div>
      )}
    </>
  )
}
