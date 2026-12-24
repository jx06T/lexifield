import { useState } from 'react'
import { Flag, Pencil, ShieldOff } from 'lucide-react'
import { normalizeContrast, reviseQuestion, types } from './contrast.js'
import { Listen } from './Speech.jsx'

export function QuestionTools({ item, practice, updatePractice, audio }) {
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [reporting, setReporting] = useState(false)
  const edit = practice.edits[item.key]
  const disabled = edit?.disabled
  function save(change) {
    audio.stop()
    if (!updatePractice(reviseQuestion(practice, item, change))) {
      setNotice('儲存失敗，請檢查瀏覽器儲存空間。')
      return
    }
    setEditing(false)
    setReporting(false)
    setNotice(change.disabled ? '已停用，該題紀錄已移出能力統計。' : '已儲存')
  }

  function correct(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    try {
      const question = {
        type: item.type, prompt: item.prompt, answer: values.get('answer'),
        meaning: values.get('meaning'), verified: true,
        options: item.options.map((o, i) => ({ ...o, reason: values.get('reason' + i) })),
      }
      if (values.get('usage').trim()) question.usage = values.get('usage')
      const { questions } = normalizeContrast({ questions: [question] }, item.word, '修正題目')
      save({ question: questions[0], report: '', disabled: false })
    } catch (error) {
      setNotice(error.message)
    }
  }
  return (
    <div className="item-tools">
      {edit?.report && <p className="error">已回報 · {edit.report}</p>}
      <div className="mini-actions">
        <button onClick={() => { setReporting(!reporting); setEditing(false) }}>
          <Flag size={14} />回報問題
        </button>
        <button onClick={() => { setEditing(!editing); setReporting(false) }}>
          <Pencil size={14} />修改答案
        </button>
        <button onClick={() => save({ disabled: !disabled, report: '' })}>
          <ShieldOff size={14} />{disabled ? '重新啟用' : '停用此題'}
        </button>
      </div>
      {reporting && (
        <form className="comparison-form" onSubmit={(event) => {
          event.preventDefault()
          const report = new FormData(event.currentTarget).get('report').trim()
          if (!report) return setNotice('請填寫問題內容。')
          save({ report, disabled: true })
        }}>
          <label>問題說明
            <textarea className="text-field" name="report" required rows={2}
              placeholder="例如 B 在這裡也合理，兩個答案都說得通。"/>
          </label>
          <button className="secondary">記下問題並停用</button>
          <p className="helper">回報保存在本機，可在題庫管理查看。</p>
        </form>
      )}
      {editing && (
        <form className="comparison-form" onSubmit={correct}>
          <label>正確答案
            <select name="answer" className="text-field" defaultValue={item.answer}>
              {item.options.map((o) => <option key={o.text}>{o.text}</option>)}
            </select>
          </label>
          <label>情境詞義<input className="text-field" name="meaning" required defaultValue={item.meaning} /></label>
          <label>常見搭配<input className="text-field" name="usage" defaultValue={item.usage} /></label>
          {item.options.map((option, i) => (
            <label key={option.text}>{option.text} 的解析
              <textarea name={'reason' + i} className="text-field" defaultValue={option.reason} required rows={2} />
            </label>
          ))}
          <label className="contrast-check"><input type="checkbox" required />已逐項核對，只有一個正解</label>
          <p className="helper">儲存後會重新啟用此題，舊版作答保留在紀錄中，另計新版統計。</p>
          <button className="primary">儲存修正</button>
        </form>
      )}
      {notice && <p className="helper" role="status">{notice}</p>}
    </div>
  )
}

export function Explanation({ item, result, openWord, audio, ...props }) {
  const solution = item.prompt.includes('___')
    ? item.prompt.replace(/_{3,}/, () => item.answer) : ''
  return (
    <section className="choice-feedback">
      <h3 className={result.correct ? 'is-right' : 'is-wrong'}>
        {result.correct ? '答對了' : '再看一次'} · {item.answer}
      </h3>
      <p><b>{item.word}</b>　{item.meaning}</p>
      {solution && <div className="between"><p lang="en">{solution}</p><Listen audio={audio} text={solution} /></div>}
      {item.usage && <p>常見搭配 · {item.usage}</p>}
      <ol>
        {item.options.map((o, i) => (
          <li key={o.text}>
            <b className={o.text === item.answer ? 'is-right' : o.text === result.choice ? 'is-wrong' : ''}>
              {'ABCD'[i]}. {o.text}
              {o.text === item.answer && ' · 正解'}
              {o.text === result.choice && ' · 你的選擇'}
            </b>
            <p>{o.reason}</p>
          </li>
        ))}
      </ol>
      <button className="secondary" onClick={() => openWord(item.deckId, item.index)}>
        查看 {item.word} 單字卡
      </button>
      <QuestionTools {...props} item={item} audio={audio} />
    </section>
  )
}
