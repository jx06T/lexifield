import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check, Pencil, Plus, Trash2 } from 'lucide-react'

function DeckEditor({ round, onBack, onSave, onDelete }) {
  const [title, setTitle] = useState(round.data.title)
  const [level, setLevel] = useState(String(round.data.level ?? ''))
  const [range, setRange] = useState(round.data.range)
  const [batch, setBatch] = useState(round.data.batch ?? '')
  const [scanCount, setScanCount] = useState(String(round.data.scanCount ?? ''))
  const trackBatch = round.data.mode === 'gsat5' || round.data.batch || round.data.scanCount
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const heading = useRef(null)

  useEffect(() => heading.current?.focus(), [confirmDelete])

  function submit(event) {
    event.preventDefault()
    const value = level === '' ? null : Number(level)
    if (!title.trim()) {
      setError('請輸入字集名稱。')
      return
    }
    if (value !== null && (!Number.isSafeInteger(value) || value < 1)) {
      setError('Level 必須是正整數。')
      return
    }
    const metadata = { title: title.trim(), level: value, range: range.trim() }
    if (trackBatch) {
      const count = scanCount === '' ? undefined : Number(scanCount)
      if (count != null && (!Number.isSafeInteger(count) || count < round.data.words.length)) {
        setError('掃描總數必須是整數，且不得少於已匯入的單字數。')
        return
      }
      metadata.batch = batch.trim()
      metadata.scanCount = count
    }
    setError(onSave(metadata))
  }

  if (confirmDelete) {
    return (
      <div className="dialog-body deck-editor">
        <h3 ref={heading} tabIndex={-1}>刪除這輪字集</h3>
        <p>
          確定刪除「{round.data.title}」？這輪的閱讀進度、收藏、筆記和測驗紀錄也會移除。
        </p>
        {error && (
          <p className="error" role="alert">{error}</p>
        )}
        <div className="dialog-actions">
          <button
            className="secondary"
            onClick={() => {
              setError('')
              setConfirmDelete(false)
            }}
          >
            取消
          </button>
          <button
            className="primary deck-delete-confirm"
            onClick={() => setError(onDelete())}
          >
            確定刪除
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="dialog-body deck-editor" onSubmit={submit}>
      <h3 ref={heading} tabIndex={-1}>編輯字集</h3>
      <label>
        字集名稱
        <input
          className="text-field"
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <div className="deck-editor-fields">
        <label>
          Level
          <input
            className="text-field"
            type="number"
            min="1"
            step="1"
            required={round.data.level !== null}
            value={level}
            disabled={round.data.mode === 'gsat5'}
            onChange={(event) => setLevel(event.target.value)}
          />
        </label>
        <label>
          編號範圍
          <input
            className="text-field"
            placeholder="例如 496–540"
            value={range}
            onChange={(event) => setRange(event.target.value)}
          />
        </label>
      </div>
      {trackBatch && (
        <div className="deck-editor-fields">
          <label>
            批次名稱
            <input
              className="text-field"
              value={batch}
              onChange={(event) => setBatch(event.target.value)}
            />
          </label>
          <label>
            原始掃描總數
            <input
              className="text-field"
              type="number"
              min={round.data.words.length}
              step="1"
              inputMode="numeric"
              value={scanCount}
              onChange={(event) => setScanCount(event.target.value)}
            />
          </label>
        </div>
      )}
      {error && (
        <p className="error" role="alert">{error}</p>
      )}
      <div className="deck-editor-actions">
        <button
          className="secondary deck-delete"
          type="button"
          onClick={() => {
            setError('')
            setConfirmDelete(true)
          }}
        >
          <Trash2 size={16} />
          刪除
        </button>
        <div className="dialog-actions">
          <button className="secondary" type="button" onClick={onBack}>
            返回
          </button>
          <button className="primary" type="submit">
            儲存
          </button>
        </div>
      </div>
    </form>
  )
}

export function DeckManager({
  decks,
  activeId,
  onOpen,
  onImport,
  onSave,
  onDelete,
}) {
  const [editing, setEditing] = useState(null)
  const [status, setStatus] = useState('')
  const round = decks.find((deck) => deck.id === editing)

  function complete(error, message) {
    if (error) return error
    setEditing(null)
    setStatus(message)
    return ''
  }
  if (round) {
    return (
      <DeckEditor
        key={round.id}
        round={round}
        onBack={() => setEditing(null)}
        onSave={(metadata) =>
          complete(onSave(round.id, metadata), '已儲存字集資料。')
        }
        onDelete={() => complete(onDelete(round.id), '已刪除這輪字集。')}
      />
    )
  }

  const groups = new Map()
  for (const deck of decks) {
    const level = deck.data.level
    if (!groups.has(level)) groups.set(level, [])
    groups.get(level).push(deck)
  }
  const levels = [...groups.keys()].sort(
    (a, b) => (a ?? Infinity) - (b ?? Infinity),
  )

  return (
    <div className="dialog-body deck-list">
      {status && (
        <p className="helper" role="status">{status}</p>
      )}
      {levels.map((level) => (
        <section className="deck-group" key={level ?? 'unknown'}>
          <h3>{level === null ? '未指定 Level' : `Level ${level}`}</h3>
          <ul>
            {groups.get(level).map((deck) => (
              <li className="deck-row" key={deck.id}>
                <button
                  className="deck-open"
                  aria-current={activeId === deck.id ? 'true' : undefined}
                  onClick={() => onOpen(deck)}
                >
                  <BookOpen size={18} aria-hidden="true" />
                  <span>
                    <b>{deck.data.title}</b>
                    <small>
                      {deck.data.batch && `${deck.data.batch} · `}
                      {deck.data.scanCount && `掃描 ${deck.data.scanCount} · `}
                      {deck.data.words.length} 個單字
                      {deck.data.range && ` · ${deck.data.range}`}
                      {deck.id === 'sample' && ' · 範例'}
                    </small>
                  </span>
                  {activeId === deck.id && <Check size={16} aria-hidden="true" />}
                </button>
                {deck.id !== 'sample' && (
                  <button
                    className="deck-edit"
                    aria-label={`編輯 ${deck.data.title}`}
                    onClick={() => {
                      setStatus('')
                      setEditing(deck.id)
                    }}
                  >
                    <Pencil size={15} aria-hidden="true" />
                    編輯
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button className="secondary deck-import" onClick={onImport}>
        <Plus size={17} />
        匯入其他教材
      </button>
    </div>
  )
}
