import { useState } from 'react'
import { BookMarked, ChevronDown, Eye } from 'lucide-react'
import { Listen } from './Speech.jsx'
import { hasGoals } from './goals.js'
import { BatchReview } from './BatchReview.jsx'

export function Summary({ deck, audio, id, progress, go }) {
  const [revealed, setRevealed] = useState([])
  const sections = deck.sections
  const targeted = hasGoals(deck)
  return (
    <section className="workspace-page">
      <div className="page-heading">
        <BookMarked />
        <h2>本輪總整理</h2>
      </div>
      {targeted && (
        <BatchReview deck={deck} id={id} audio={audio} progress={progress} go={go} />
      )}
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
      {!targeted && !sections.length && !deck.phrases.length && (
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
