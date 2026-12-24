import { useState } from 'react'
import { bankCard, cardKey, cleanKey, normalizeContrast, relations } from './contrast.js'
import { Listen } from './Speech.jsx'

function LinkForm({ initial, target, save, cancel }) {
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const item = {
        word: form.get('word'), type: form.get('type'), meaning: form.get('meaning'),
        reason: form.get('reason') || undefined,
        verified: form.has('verified'), pos: form.get('pos') || undefined,
      }
      const { related } = normalizeContrast({ related: [item] }, target, target)
      setError(save(related[0]))
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <form className="comparison-form" onSubmit={submit}>
      <label>易混字或搭配
        <input name="word" className="text-field" defaultValue={initial?.word} required />
      </label>
      <label>比較類型
        <select name="type" className="text-field" defaultValue={initial?.type ?? 'form'}>
          {Object.entries(relations).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label>中文詞義
        <input name="meaning" className="text-field" defaultValue={initial?.meaning} required />
      </label>
      <label>詞性（選填）
        <input name="pos" className="text-field" defaultValue={initial?.pos} />
      </label>
      <label>與 {target} 的差異或排除理由
        <textarea className="text-field" name="reason" rows={2} defaultValue={initial?.reason} />
      </label>
      <label className="contrast-check">
        <input name="verified" type="checkbox" defaultChecked={initial?.verified} />
        已確認此詞不符合目標字的核心義，可當作干擾選項
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={cancel}>取消</button>
        <button type="submit" className="primary">儲存關聯</button>
      </div>
    </form>
  )
}

export function RelatedWords({ deckId, index, word, practice, updatePractice, audio }) {
  const [editing, setEditing] = useState(null)
  const [suggested, setSuggested] = useState(null)
  const key = cardKey(deckId, index)
  const card = bankCard(practice, deckId, index, word)
  const related = card.related ?? []
  const mistakes = new Map()
  for (const a of practice.attempts) {
    if (a.deckId !== deckId || a.index !== index || a.correct || a.invalid) continue
    const other = cleanKey(a.distractor)
    const record = mistakes.get(other) ?? { text: a.distractor, count: 0 }
    record.count++
    mistakes.set(other, record)
  }
  function replace(pairs) {
    const cards = { ...practice.cards, [key]: { related: pairs, questions: card.questions ?? [] } }
    if (!updatePractice({ ...practice, cards })) return '儲存失敗，請檢查瀏覽器空間。'
    setEditing(null)
    return ''
  }
  function save(pair) {
    const items = [...related]
    if (cleanKey(pair.word) === cleanKey(word.word)) return '請輸入與目標字不同的易混字。'
    if (items.some((r, i) => i !== editing && cleanKey(r.word) === cleanKey(pair.word)))
      return '這個易混字已在清單中，請編輯原關聯。'
    items[editing] = pair
    return replace(items)
  }
  return (
    <details className="extra-notes comparison-notes">
      <summary>易混字比較（{new Set([...related.map((r) => cleanKey(r.word)), ...mistakes.keys()]).size}）</summary>
      {related.map((pair, i) => {
        const entry = mistakes.get(cleanKey(pair.word))
        return (
          <div className="comparison-row" key={pair.word}>
            <div className="between">
              <strong>{pair.word} {pair.pos}</strong>
              <Listen text={pair.word} audio={audio} />
            </div>
            <p>{relations[pair.type]} · {pair.meaning}</p>
            {pair.reason && <p className="helper">{pair.reason}</p>}
            <div className="between">
              <small>{entry ? '誤選 ' + entry.count + ' 次' : pair.verified ? '可用於詞義題' : '僅供比較'}</small>
              <div className="mini-actions">
                <button className="text-action" onClick={() => {
                  setSuggested(null)
                  setEditing(i)
                }}>編輯</button>
                <button className="text-action" onClick={() => replace(related.filter((_, j) => j !== i))}>
                  移除
                </button>
              </div>
            </div>
          </div>
        )
      })}
      {[...mistakes].map(([term, pair]) => (
        !related.some((r) => cleanKey(r.word) === term) && (
          <div key={term} className="comparison-row between">
            <span>曾誤選 <b>{pair.text}</b> · {pair.count} 次</span>
            <button className="text-action" onClick={() => {
              setSuggested({ word: pair.text, type: 'confused' })
              setEditing(related.length)
            }}>補上差異</button>
          </div>
        )
      ))}
      {editing == null ? (
        <button className="secondary" onClick={() => {
          setSuggested(null)
          setEditing(related.length)
        }}>新增易混字</button>
      ) : (
        <LinkForm key={suggested?.word ?? editing} initial={related[editing] ?? suggested}
          target={word.word} save={save}
          cancel={() => setEditing(null)} />
      )}
    </details>
  )
}
