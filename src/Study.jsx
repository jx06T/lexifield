import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  AudioLines,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  NotebookPen,
  Search,
  TextQuote,
} from 'lucide-react'
import { Listen } from './Speech.jsx'
import { read } from './library.js'
import { RelatedWords } from './RelatedWords.jsx'
import { matchesGoal, scopes, wordChunks } from './goals.js'

const posNames = {
  'n.': '名詞',
  'v.': '動詞',
  'adj.': '形容詞',
  'adv.': '副詞',
}
function Translation({ text, chunks }) {
  if (chunks?.length) {
    const marked = Array.from(text.matchAll(/【([^】]+)】/g), (match) => match[1])
    return (
      <English
        text={text.replace(/[【】]/g, '')}
        highlights={[...marked, ...chunks.map((chunk) => chunk.zh)]}
      />
    )
  }
  return text
    .split(/(【[^】]*】)/)
    .map((s, i) =>
      s.startsWith('【') ? <strong key={i}>{s.slice(1, -1)}</strong> : s,
    )
}
function English({ text, highlights }) {
  if (!highlights.length) return text
  const alternatives = [...highlights]
    .sort((a, b) => b.length - a.length)
    .map((phrase) => phrase.replace(/[.*+?^{}()|[\]\\$]/g, '\\$&'))
  const pattern = new RegExp('(' + alternatives.join('|') + ')', 'g')
  return text.split(pattern).map((part, index) =>
    index % 2 === 1 ? <strong key={index}>{part}</strong> : part,
  )
}

function WordHeading({ word, audio }) {
  const heading = useRef(null)

  useLayoutEffect(() => {
    const title = heading.current
    const line = title.parentElement
    const text = document.createRange()
    text.selectNodeContents(title)

    function fit() {
      title.style.fontSize = ''
      title.style.whiteSpace = 'nowrap'
      const available = title.getBoundingClientRect().width
      const natural = text.getBoundingClientRect().width
      if (available <= 0 || natural <= available) return

      const base = parseFloat(getComputedStyle(title).fontSize)
      const minimum = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      )
      const size = Math.max(minimum, (base * (available - 1)) / natural)
      title.style.fontSize = `${size}px`
      if (text.getBoundingClientRect().width > available)
        title.style.whiteSpace = ''
    }

    fit()
    const observer = window.ResizeObserver ? new ResizeObserver(fit) : null
    observer?.observe(line)
    const fonts = document.fonts
    fonts?.addEventListener('loadingdone', fit)
    return () => {
      observer?.disconnect()
      fonts?.removeEventListener('loadingdone', fit)
    }
  }, [word])

  return (
    <div className="word-line">
      <h2 lang="en" ref={heading}>
        {word}
      </h2>
      <Listen text={word} audio={audio} large />
    </div>
  )
}

export function IndexList({ deck, index, saved, onSelect }) {
  const [query, setQuery] = useState('')
  const [onlySaved, setOnlySaved] = useState(false)
  const listRef = useRef(null)
  useEffect(() => {
    const list = listRef.current
    const current = list?.querySelector('[aria-current="true"]')
    if (
      current &&
      (current.offsetTop < list.scrollTop ||
        current.offsetTop + current.offsetHeight >
          list.scrollTop + list.clientHeight)
    )
      list.scrollTop = current.offsetTop
  }, [index])
  const rows = deck.words
    .map((w, i) => ({ w, i }))
    .filter(
      ({ w, i }) =>
        (!onlySaved || saved.includes(i)) &&
        (w.word + ' ' + w.meaning + ' ' + w.number)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
  return (
    <section className="index-panel">
      <div className="panel-title">
        <span className="title-icon">
          <List size={20} />
        </span>
        <h2>單字索引</h2>
        <span className="count-chip">{deck.words.length}</span>
      </div>
      <div className="search-box">
        <Search size={16} />
        <input
          aria-label="搜尋單字"
          placeholder="搜尋單字…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="filter-tabs">
        <button
          className={!onlySaved ? 'chosen' : ''}
          onClick={() => setOnlySaved(false)}
        >
          全部
        </button>
        <button
          className={onlySaved ? 'chosen' : ''}
          onClick={() => setOnlySaved(true)}
        >
          <Bookmark size={13} />
          已收藏 {saved.length}
        </button>
      </div>
      <div className="index-scroll" ref={listRef}>
        {rows.map(({ w, i }) => (
          <button
            key={i}
            aria-current={i === index}
            className={'index-word ' + (i === index ? 'current' : '')}
            onClick={() => onSelect(i)}
          >
            <span className="word-no">{w.number}</span>
            <span lang="en">{w.word}</span>
            {i === index ? (
              <AudioLines className="row-icon" size={16} />
            ) : saved.includes(i) ? (
              <Bookmark className="row-icon" size={14} />
            ) : null}
          </button>
        ))}
        {!rows.length && (
          <p className="empty">
            {onlySaved ? '這裡會顯示你收藏的單字。' : '沒有符合的單字。'}
          </p>
        )}
      </div>
    </section>
  )
}
function WordNotes({ deckId, index, persist }) {
  const field = useId()
  const storageKey = 'notes.' + deckId
  const [note, setNote] = useState(() => {
    try {
      const value = read(storageKey, {})?.[index]
      return typeof value === 'string' ? value : ''
    } catch {
      return ''
    }
  })
  const [saveFailed, setSaveFailed] = useState(false)

  function change(text) {
    setNote(text)
    try {
      const notes = { ...read(storageKey, {}) }
      if (text) notes[index] = text
      else delete notes[index]
      setSaveFailed(!persist(storageKey, notes))
    } catch {
      setSaveFailed(true)
    }
  }

  return (
    <section className="personal-note">
      <label className="block-heading" htmlFor={field}>
        <NotebookPen size={16} aria-hidden="true" />
        我的筆記
      </label>
      <textarea
        className="text-field"
        id={field}
        rows={5}
        value={note}
        placeholder="寫下自己的聯想或複習提醒…"
        onChange={(event) => change(event.target.value)}
      />
      {saveFailed && (
        <p className="error" role="alert">
          筆記未能儲存，請檢查瀏覽器儲存空間。
        </p>
      )}
    </section>
  )
}

export function Study({
  deck,
  deckId,
  practice,
  updatePractice,
  index,
  saved,
  go,
  toggleSaved,
  targeted,
  reviewed,
  toggleReviewed,
  audio,
  persist,
  blocked,
  onReview,
}) {
  const word = deck.words[index]
  const notes = targeted ? word.blocks.filter((b) => b.kind === 'note') : []
  const chunks = targeted ? wordChunks(word) : []
  const scroll = useRef(null)
  const gesture = useRef(null)
  const favorite = saved.includes(index)
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [index, deck])
  useEffect(() => {
    function keyboard(e) {
      if (
        blocked ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      )
        return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        go(index + (e.key === 'ArrowRight' ? 1 : -1))
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [go, index, blocked])
  function touchEnd(e) {
    const start = gesture.current
    gesture.current = null
    if (!start || e.touches.length || !e.changedTouches.length) return
    const dx = e.changedTouches[0].clientX - start.x,
      dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) > 55 && Math.abs(dx) > 1.6 * Math.abs(dy))
      go(index + (dx < 0 ? 1 : -1))
  }
  let lastKind = ''
  return (
    <div className="study-grid">
      <div className="study-main">
        <article className="word-card">
          <div
            className="card-scroll"
            ref={scroll}
            onTouchStart={(e) => {
              gesture.current =
                e.touches.length === 1 && e.target.tagName !== 'TEXTAREA'
                  ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
                  : null
            }}
            onTouchMove={(e) => {
              if (
                gesture.current &&
                (e.touches.length !== 1 ||
                  Math.abs(e.touches[0].clientY - gesture.current.y) > 30)
              )
                gesture.current = null
            }}
            onTouchEnd={touchEnd}
            onTouchCancel={() => {
              gesture.current = null
            }}
          >
            <div className="card-top">
              <span className="number-label">
                <span />
                {deck.level === null
                  ? `WORD ${word.number}`
                  : `LEVEL ${deck.level} · ${word.number}`}
              </span>
              <button
                className={'save ' + (favorite ? 'on' : '')}
                aria-pressed={favorite}
                onClick={toggleSaved}
              >
                <Bookmark size={16} fill={favorite ? 'currentColor' : 'none'} />
                {favorite ? '已收藏' : '收藏'}
              </button>
            </div>
            <WordHeading word={word.word} audio={audio} />
            {(word.ipa || word.pos) && (
              <div className="phonetics">
                {word.ipa && <span>{word.ipa}</span>}
                {word.pos && (
                  <span className="pos">
                    {word.pos} {posNames[word.pos]}
                  </span>
                )}
              </div>
            )}
            {word.meaning && <p className="meaning">
              {targeted ? <Translation text={word.meaning} /> : word.meaning}
            </p>}
            {targeted && (
              <div className="study-goals">
                <span className="pos">{scopes[word.goal ?? 'recognition']}</span>
                {word.spelling && <span className="pos">拼字</span>}
                {matchesGoal(word, 'important') && <span className="pos">★ 重點字</span>}
                <button className="review-toggle" aria-pressed={reviewed} onClick={toggleReviewed}>
                  {reviewed ? '✓ 已複習' : '標為已複習'}
                </button>
              </div>
            )}
            {!!word.labels.length && !targeted && (
              <p className="source-labels">
                {word.labels
                  .map((label) =>
                    label === '☆' || label === '★'
                      ? '☆ 重點字'
                      : label.replace(/[【】]/g, ''),
                  )
                  .join(' · ')}
              </p>
            )}
            <div className="card-body">
              {word.blocks.map((b, i) => {
                if (targeted && b.kind === 'note') return null
                const previous = lastKind
                lastKind = b.kind
                if (b.kind === 'sense')
                  return (
                    <h3 key={i} className="sense">
                      {b.text}
                    </h3>
                  )
                if (b.kind === 'note')
                  return (
                    <div key={i}>
                      {previous !== 'note' && (
                        <h3 className="block-heading">
                          <BookOpen size={16} />
                          補充筆記
                        </h3>
                      )}
                      <p className="notes">{b.text}</p>
                    </div>
                  )
                return (
                  <div key={i}>
                    {previous !== 'example' && (
                      <h3 className="block-heading">
                        <TextQuote size={18} />
                        例句與用法
                      </h3>
                    )}
                    <div className="example">
                      <div>
                        <p lang="en">
                          <English text={b.en} highlights={b.highlights} />
                        </p>
                        {(b.zh || b.pos) && (
                          <p className="zh">
                            {b.zh && <Translation text={b.zh} chunks={b.chunks} />}
                            {b.zh && b.pos && ' '}
                            {b.pos && (
                              <span className="pos example-pos">{b.pos}</span>
                            )}
                          </p>
                        )}
                      </div>
                      <Listen text={b.en} audio={audio} />
                    </div>
                  </div>
                )
              })}
            </div>
            {!!chunks.length && (
              <section className="core-chunks">
                <h3 className="block-heading"><TextQuote size={17} />常見語塊</h3>
                {chunks.map((chunk, i) => (
                  <div key={i} className="between">
                    <div><strong lang="en">{chunk.en}</strong> <span>{chunk.zh}</span></div>
                    <Listen text={chunk.en} audio={audio} />
                  </div>
                ))}
              </section>
            )}
            {(notes.length > 0 || word.marks || word.markNote || (targeted && word.labels.length > 0)) && (
              <details key={'extra:' + deckId + ':' + index} className="extra-notes">
                <summary>延伸筆記與紙本標記</summary>
                {notes.map((note, i) => <p key={i} className="notes">{note.text}</p>)}
                {word.marks && <p className="helper">原始標記 · {word.marks.join('、')}</p>}
                {!!word.labels.length && <p className="helper">教材標籤 · {word.labels.join('、')}</p>}
                {word.markNote && <p className="notes">{word.markNote}</p>}
              </details>
            )}
            <RelatedWords
              key={'related:' + deckId + ':' + index}
              deckId={deckId}
              index={index}
              word={word}
              practice={practice}
              updatePractice={updatePractice}
              audio={audio}
            />
            <WordNotes
              key={deckId + ':' + index}
              deckId={deckId}
              index={index}
              persist={persist}
            />
          </div>
          <div className="card-controls">
            <button
              className="secondary"
              disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft size={17} />
              上一張
            </button>
            <div className="position">
              <span>
                <b>{String(index + 1).padStart(2, '0')}</b> /{' '}
                {String(deck.words.length).padStart(2, '0')}
              </span>
              <progress
                aria-label="教材閱讀位置"
                value={index + 1}
                max={deck.words.length}
              />
            </div>
            <button
              className="primary"
              onClick={() =>
                index + 1 === deck.words.length ? onReview() : go(index + 1)
              }
            >
              {index + 1 === deck.words.length ? '看總整理' : '下一張'}
              <ChevronRight size={17} />
            </button>
          </div>
        </article>
      </div>
      <aside className="desktop-index">
        <IndexList deck={deck} index={index} saved={saved} onSelect={go} />
      </aside>
    </div>
  )
}
