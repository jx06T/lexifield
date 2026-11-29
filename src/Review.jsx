import { useState } from 'react'
import {
  BookMarked,
  Check,
  ChevronDown,
  Eye,
  GraduationCap,
  Languages,
  RotateCcw,
} from 'lucide-react'
import { Listen } from './Speech.jsx'
import { read } from './library.js'

export function Summary({ deck, audio }) {
  const [revealed, setRevealed] = useState([])
  const sections = deck.sections
  return (
    <section className="workspace-page">
      <div className="page-heading">
        <BookMarked />
        <h2>本輪總整理</h2>
      </div>
      {!!deck.focus.length && (
        <div className="focus-panel">
          <h3>本輪學習重點</h3>
          <ul>
            {deck.focus.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {sections.map((s, i) => (
        <details key={i} className="summary-group" open={i === 0}>
          <summary>
            {s.title}
            <ChevronDown size={18} />
          </summary>
          {s.rows.map(([a, b], j) => (
            <div className="summary-row" key={j}>
              <b>{a}</b>
              <span>{b}</span>
            </div>
          ))}
          {s.notes.map((n, j) => (
            <p className="subnote" key={j}>
              {n}
            </p>
          ))}
        </details>
      ))}
      {!!deck.phrases.length && (
        <details className="summary-group" open>
          <summary>
            中文 → 英文語塊 <small>{deck.phrases.length} 組</small>
            <ChevronDown size={18} />
          </summary>
          {deck.phrases.map((p, i) => (
            <div key={i} className="summary-row phrase-row">
              <b>{p.zh}</b>
              {p.en ? (
                <div className="phrase-answer">
                  <button
                    aria-expanded={revealed.includes(i)}
                    className="reveal"
                    onClick={() =>
                      setRevealed(
                        revealed.includes(i)
                          ? revealed.filter((x) => x !== i)
                          : [...revealed, i],
                      )
                    }
                  >
                    {revealed.includes(i) ? (
                      p.en
                    ) : (
                      <>
                        <Eye size={15} />
                        顯示英文
                      </>
                    )}
                  </button>
                  {revealed.includes(i) && <Listen text={p.en} audio={audio} />}
                </div>
              ) : (
                <span>缺少英文答案</span>
              )}
            </div>
          ))}
        </details>
      )}
      {!sections.length && !deck.phrases.length && (
        <div className="summary-group">
          <h3>單字一覽</h3>
          {deck.words.map((w, i) => (
            <div className="summary-row" key={i}>
              <b>{w.word}</b>
              <span>{w.meaning || '詳見單字卡'}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function Quiz({ deck, id, audio, persist }) {
  const phraseQuestions = deck.phrases.filter((p) => p.en)
  const questions = phraseQuestions.length
    ? phraseQuestions
    : deck.words
        .filter((w) => w.meaning)
        .map((w) => ({ zh: w.meaning, en: w.word }))
  const storageKey = 'quiz.' + id
  const [session, setSession] = useState(() => {
    const empty = { round: null, results: [], seen: false, draft: '' }
    try {
      const saved = read(storageKey, null)
      if (
        !Array.isArray(saved?.round) ||
        !saved.round.length ||
        !saved.round.every((i) => Number.isInteger(i) && questions[i])
      )
        return empty
      if (
        !Array.isArray(saved.results) ||
        saved.results.length > saved.round.length ||
        saved.results.some((v) => typeof v !== 'boolean')
      )
        return empty
      return { ...empty, ...saved }
    } catch {
      return empty
    }
  })
  const { results, seen, draft } = session
  const round = session.round?.map((i) => questions[i])
  const current = round?.[results.length]
  function update(patch) {
    const next = { ...session, ...patch }
    setSession(next)
    persist(storageKey, next)
  }
  function start(items) {
    audio.stop()
    update({
      round: items.map((item) => questions.indexOf(item)),
      results: [],
      draft: '',
      seen: false,
    })
  }
  function grade(ok) {
    audio.stop()
    update({ results: [...results, ok], seen: false, draft: '' })
  }
  function setSeen(seen) {
    update({ seen })
  }
  function setDraft(draft) {
    update({ draft })
  }
  return (
    <section className="workspace-page quiz-page">
      <div className="page-heading">
        <GraduationCap />
        <h2>{phraseQuestions.length ? '語塊回想測驗' : '單字回想測驗'}</h2>
      </div>
      {!round ? (
        <div className="quiz-content">
          <div className="quiz-emblem">
            <Languages size={32} />
          </div>
          <h3>看中文，回想英文</h3>
          <p>先試著說出或寫下答案，再翻開英文核對。</p>
          <p className="quiz-total">{questions.length} 題</p>
          {!!(deck.phrases.length - phraseQuestions.length) && (
            <p>
              有 {deck.phrases.length - phraseQuestions.length}{' '}
              組語塊缺少英文答案，已略過。
            </p>
          )}
          {questions.length ? (
            <button className="primary" onClick={() => start(questions)}>
              開始測驗
            </button>
          ) : (
            <p>請匯入含有中英文語塊或單字詞義的教材。</p>
          )}
        </div>
      ) : current ? (
        <div className="quiz-content">
          <div className="quiz-count">
            第 {results.length + 1} / {round.length} 題
          </div>
          <progress
            value={results.length}
            max={round.length}
            aria-label="測驗進度"
          />
          <h3>{current.zh}</h3>
          <input
            className="text-field"
            placeholder="輸入英文，或在心中作答"
            aria-label="我的答案"
            value={draft}
            disabled={seen}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) setSeen(true)
            }}
          />
          {seen ? (
            <>
              <div className="answer">
                <span>教材答案</span>
                <div>
                  {current.en}
                  <Listen audio={audio} text={current.en} />
                </div>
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
            <button className="primary" onClick={() => setSeen(true)}>
              <Eye size={17} />
              揭曉答案
            </button>
          )}
        </div>
      ) : (
        <div className="quiz-content">
          <div className="quiz-emblem">
            <Check size={32} />
          </div>
          <h3>完成本次測驗</h3>
          <p>
            已記住 {results.filter(Boolean).length} / {round.length} 題
          </p>
          <div className="actions">
            {results.includes(false) && (
              <button
                className="primary"
                onClick={() => start(round.filter((_, i) => !results[i]))}
              >
                重練未熟題目
              </button>
            )}
            <button className="secondary" onClick={() => start(questions)}>
              重新測驗
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
