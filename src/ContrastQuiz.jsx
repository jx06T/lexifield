import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, FileInput, ListChecks, RotateCcw, Settings2 } from 'lucide-react'
import { loadProgress } from './library.js'
import { scopes } from './goals.js'
import {
  buildBank, cardKey, filterBank, gradeChoice, makeRound, pauseRound, practiceHistory, types,
} from './contrast.js'
import { Explanation, QuestionTools } from './QuestionReview.jsx'

function SelectField({ label, value, change, options }) {
  return (
    <label>{label}
      <select className="text-field" value={value} onChange={(e) => change(e.target.value)}>
        {Object.entries(options).map(([key, name]) => <option value={key} key={key}>{name}</option>)}
      </select>
    </label>
  )
}

function PracticeRecords({ practice, history, decks, openWord, deckIds }) {
  const attempts = practice.attempts.filter((a) => deckIds.includes(a.deckId))
  if (!attempts.length) return null
  const skills = new Map()
  const pairs = []
  const names = new Map(decks.map((deck) => [deck.id, deck.data]))
  for (const a of attempts) {
    if (a.invalid) continue
    const stat = skills.get(a.type) ?? { total: 0, correct: 0 }
    stat.total++
    if (a.correct) stat.correct++
    skills.set(a.type, stat)
  }
  for (const [term, group] of history.pairs) {
    const [id, index] = JSON.parse(term)
    const word = names.get(id)?.words[index]
    if (!word || !deckIds.includes(id)) continue
    for (const [other, count] of group) pairs.push({ id, index, word, other, count })
  }
  pairs.sort((a, b) => b.count - a.count)
  return (
    <section className="practice-records">
      <h3>分項表現</h3>
      {[...skills].map(([skill, stat]) => (
        <div className="skill-line" key={skill}>
          <span>{types[skill]}</span>
          <progress value={stat.correct} max={stat.total} aria-label={types[skill]} />
          <b>{stat.correct} / {stat.total}</b>
        </div>
      ))}
      {!!pairs.length && (
        <details>
          <summary>實際誤選（{pairs.length} 組）</summary>
          {pairs.map(({ id, index, word, other, count }) => (
            <button className="pair-row" key={JSON.stringify([id, index, other])}
              onClick={() => openWord(id, index)}>
              <span>{word.word} → {other}</span>
              <meter min={0} max={pairs[0].count} value={count} aria-label="誤選次數" />
              <span>{count} 次</span>
            </button>
          ))}
        </details>
      )}
      <details>
        <summary>作答紀錄（{attempts.length} 筆）</summary>
        {[...attempts].reverse().map((a, index) => (
          <div className="record-item" key={index}>
            <small>{new Date(a.at).toLocaleString('zh-TW')} · {types[a.type]} · {(a.ms / 1000).toFixed(1)} 秒
              {' · '}{a.repeated ? '重測' : '首答'}
              {a.confidence && (a.confidence === 'low' ? ' · 不確定' : ' · 有把握')}
            </small>
            <p>{a.prompt}</p>
            <button className="text-action" onClick={() => openWord(a.deckId, a.index)}>{a.word}</button>
            {' · '}{a.invalid ? '已排除' : a.correct ? '正確' : '答錯'} · 選了 {a.choice} · 答案 {a.answer}
          </div>
        ))}
      </details>
    </section>
  )
}

function QuestionManager({ items, ...props }) {
  const [onlyDisabled, setOnlyDisabled] = useState(false)
  const [search, setSearch] = useState('')
  const matches = items.filter((q) => (!onlyDisabled || q.disabled) &&
    (q.word.word + ' ' + q.prompt).toLowerCase().includes(search.trim().toLowerCase()))
  const [limit, setLimit] = useState(20)
  return (
    <details className="question-manager">
      <summary>題庫管理（{items.length} 題，停用 {items.filter((q) => q.disabled).length} 題）</summary>
      <input className="text-field" type="search" aria-label="搜尋題幹或單字" placeholder="搜尋題幹或單字"
        value={search} onChange={(e) => setSearch(e.target.value)} />
      <label className="contrast-check"><input type="checkbox" checked={onlyDisabled}
        onChange={(e) => setOnlyDisabled(e.target.checked)} />只看已停用或回報</label>
      {matches.slice(0, limit).map((q) => (
        <details key={q.key} className="record-item">
          <summary>{q.disabled && '停用 · '}{q.word.word} · {types[q.type]} · {q.prompt}</summary>
          <p>{q.meaning}{q.usage && ' · ' + q.usage}</p>
          {q.options.map((o) => (
            <p key={o.text}><b>{o.text === q.answer && '✓ '}{o.text}</b>　{o.reason}</p>
          ))}
          <QuestionTools {...props} item={{...q, word: q.word.word}} />
        </details>
      ))}
      {!matches.length && <p className="helper">目前沒有符合的題目。</p>}
      {matches.length > limit && <button className="secondary" onClick={() => setLimit(limit + 20)}>顯示更多</button>}
    </details>
  )
}

function Planner({ bank, history, start, resume, ...props }) {
  const { id, decks, deck, openBank, practice } = props
  const [settings, setSettings] = useState({
    range: 'current', custom: [id], level: '', goal: '', type: '', scope: 'all',
    order: 'adaptive', weightMarks: true, feedback: 'instant', mark: '',
  })
  const [count, setCount] = useState('10')
  const deckIds = settings.range === 'current' ? [id] :
    settings.range === 'all' ? decks.map((d) => d.id) : settings.custom
  const levels = [...new Set(decks.map((d) => d.data.level).filter(Boolean))].sort((a, b) => a - b)
  const available = bank.filter((q) => deckIds.includes(q.deckId))
  const marks = new Set(available.flatMap((q) => [...(q.word.marks ?? []), ...q.word.labels]).filter(Boolean))
  const recent = useMemo(() => {
    const visits = {}
    for (const d of decks) {
      const data = loadProgress(d.id, d.data.words.length)
      for (const [index, time] of Object.entries(data.visits ?? {}))
        visits[cardKey(d.id, Number(index))] = time
    }
    return visits
  }, [decks])
  const pool = filterBank(available, { ...settings, deckIds, recent }, history)
  const amount = Math.min(Number(count), pool.length)
  const pending = practice.round && (practice.round.pending ||
    practice.round.results.length < practice.round.items.length)
  function choose(field) {
    return (value) => setSettings({ ...settings, [field]: value })
  }
  return (
    <div className="contrast-home">
      <div className="page-heading">
        <ListChecks size={22} />
        <h2>單字辨析</h2>
        <button className="secondary" onClick={openBank}>
          <FileInput size={16} />追加題庫
        </button>
      </div>
      {practice.round && (
        <button className="secondary" onClick={resume}>
          {practice.round.pending ? '繼續查看本題解析' :
            pending ? '繼續第 ' + (practice.round.results.length + 1) + ' 題' : '查看上一輪解析'}
        </button>
      )}
      <div className="contrast-columns">
        <form className="contrast-plan" onSubmit={(e) => {
          e.preventDefault()
          if (Number.isSafeInteger(amount) && amount > 0) start(pool, amount, settings)
        }}>
          <SelectField label="出題字集" value={settings.range} change={choose('range')}
            options={{ current: '本批 · ' + (deck.batch || deck.title), all: '全部字集', mixed: '自選多批混合' }} />
          {settings.range === 'mixed' && (
            <fieldset className="batch-checks">
              <legend>勾選字集</legend>
              {decks.map((d) => (
                <label key={d.id} className="contrast-check">
                  <input type="checkbox" checked={deckIds.includes(d.id)}
                    onChange={(e) => choose('custom')(e.target.checked
                      ? [...deckIds, d.id] : deckIds.filter((key) => key !== d.id))} />
                  {d.data.title}{d.data.batch && ' · ' + d.data.batch}
                </label>
              ))}
            </fieldset>
          )}
          <div className="compare-fields">
            <SelectField label="題型" value={settings.type} change={choose('type')}
              options={{ '': '全部題型', ...types }} />
            <SelectField label="Level" value={settings.level} change={choose('level')}
              options={{ '': '全部級別', ...Object.fromEntries(levels.map((n) => [n, 'Level ' + n])) }} />
            <SelectField label="學習目標" value={settings.goal} change={choose('goal')}
              options={{ '': '全部目標', ...scopes }} />
            <SelectField label="複習範圍" value={settings.scope} change={choose('scope')}
              options={{ all: '所有題目', confused: '易混字專項', wrong: '上次答錯', missed: '歷史錯題', recent: '近 7 天學過' }} />
          </div>
          <details>
            <summary>抽題與解析設定</summary>
            <div className="compare-fields">
              <SelectField label="抽題方式" value={settings.order} change={choose('order')}
                options={{ adaptive: '適性複習', random: '一般隨機' }} />
              <SelectField label="顯示解析" value={settings.feedback} change={choose('feedback')}
                options={{ instant: '逐題解析', end: '結束後統一解析' }} />
              <SelectField label="紙本標記" value={settings.mark} change={choose('mark')}
                options={{ '': '全部標記', ...Object.fromEntries([...marks].map((s) => [s, s])) }} />
              <label>希望題數
                <input className="text-field" type="number" inputMode="numeric" min="1" step="1"
                  value={count} required onChange={(e) => setCount(e.target.value)} />
              </label>
            </div>
            {settings.order === 'adaptive' && (
              <label className="contrast-check"><input type="checkbox" checked={settings.weightMarks}
                onChange={(e) => choose('weightMarks')(e.target.checked)} />依紙本標記與學習目標加權</label>
            )}
          </details>
          {!!pool.length ? (
            <>
              <p className="helper">
                可出 {pool.length} 題 · {new Set(pool.map((q) => q.term)).size} 個目標字
                {pending && '。開始新一輪會取代未完成的辨析題，保留作答紀錄。'}
              </p>
              <button className="primary" disabled={!amount}>
                {pending ? '開始新一輪' : '開始辨析'} · {amount || 0} 題 <ArrowRight size={17} />
              </button>
            </>
          ) : (
            <p className="helper" role="status">
              {available.length ? '此範圍沒有可用題目，請調整篩選或檢查停用清單。' :
                '這批還缺完整的四選一題目。可追加 AI 題庫，或在單字卡加入三個已核對排除理由的易混字。'}
            </p>
          )}
          {id === 'sample' && !bank.some((q) => q.deckId === id) && (
            <p className="helper">試用範例字集時，點「追加題庫 → 載入 JSON 範例」即可預覽八種題型。</p>
          )}
        </form>
        <div className="contrast-side">
          {pending && practice.round.feedback === 'end' ? (
            <p className="helper">這輪採用統一解析，交卷後會顯示統計和題庫管理。</p>
          ) : <>
            <PracticeRecords {...props} deckIds={deckIds} history={history} />
            <QuestionManager {...props} items={available} />
          </>}
        </div>
      </div>
    </div>
  )
}

function AnswerSheet({ round, ...props }) {
  const [limit, setLimit] = useState(10)
  const correct = round.results.filter((r) => r.correct).length
  return (
    <div className="contrast-sheet">
      <h2>本輪解析</h2>
      <p>答對 {correct} / {round.items.length} 題 · 共 {Math.round(round.results.reduce((n, r) => n + r.ms, 0) / 1000)} 秒</p>
      <div className="actions">
        {correct < round.items.length && (
          <button className="primary" onClick={() => props.retry(round)}>
            <RotateCcw size={16} />重測錯題
          </button>
        )}
        <button className="secondary" onClick={props.plan}>設定下一輪</button>
      </div>
      {round.results.slice(0, limit).map((r, i) => (
        <details key={r.key} className="summary-group" open={!r.correct}>
          <summary>{i + 1}. {round.items[i].word} · {r.correct ? '答對' : '答錯'} · 選了 {r.choice}</summary>
          <p className="quiz-context">{r.prompt}</p>
          <Explanation {...props} item={round.items[i]} result={r} />
        </details>
      ))}
      {round.items.length > limit && (
        <button className="secondary" onClick={() => setLimit(limit + 10)}>載入更多解析</button>
      )}
    </div>
  )
}

function ActiveChoice({ round, practice, updatePractice, plan, next, ...props }) {
  const position = round.results.length - (round.pending ? 1 : 0)
  const q = round.items[position]
  const result = round.pending ? round.results[position] : null
  function select(choice) {
    if (result) return
    props.audio.stop()
    const updated = gradeChoice(practice, choice)
    if (updatePractice(updated)) window.scrollTo(0, 0)
  }
  return (
    <div className="choice-task">
      <div className="quiz-step">
        <span className="quiz-count">第 {position + 1} / {round.items.length} 題</span>
        <button className="secondary" onClick={plan}><Settings2 size={15} />暫停測驗</button>
      </div>
      <progress aria-label="辨析測驗進度" value={round.results.length} max={round.items.length} />
      <div className="choice-meta">{q.batch} · {types[q.type]}</div>
      <h3 className="choice-prompt">{q.prompt}</h3>
      {!result && (
        <>
          <div className="choice-options">
            {q.options.map((option, i) => (
              <button key={option.text} onClick={() => select(option.text)}>
                <span>{'ABCD'[i]}</span>{option.text}
              </button>
            ))}
          </div>
          <div className="choice-confidence" role="group" aria-label="作答信心">
            <span>信心（選填）</span>
            {[['low', '不確定'], ['high', '有把握']].map(([value, name]) => (
              <button key={value} aria-pressed={round.confidence === value}
                onClick={() => updatePractice({ ...practice, round: {
                  ...round, confidence: round.confidence === value ? '' : value,
                } })}>{name}</button>
            ))}
          </div>
          <p className="helper">{round.feedback === 'instant'
            ? '選取後立即送出並顯示解析。' : '選取後直接進入下一題，完成整輪再核對。'}</p>
        </>
      )}
      {result && (
        <>
          <button className="primary advance-choice" onClick={next}>
            {round.results.length === round.items.length ? '看本輪結果' : '下一題'}
            <ArrowRight size={16} />
          </button>
          <Explanation key={q.key} {...props} item={q} result={result}
            practice={practice} updatePractice={updatePractice} />
        </>
      )}
    </div>
  )
}

export function ContrastQuiz(props) {
  const { decks, id, practice, updatePractice, audio } = props
  const { round } = practice
  const [planning, setPlanning] = useState(() => !round || round.paused || round.owner !== id)
  const completed = round && round.items.length === round.results.length && !round.pending
  const needsBank = planning || !round || round.paused || completed
  const history = useMemo(() => needsBank ? practiceHistory(practice.attempts) : null,
    [needsBank, practice.attempts])
  const bank = useMemo(
    () => history ? buildBank(decks, practice, history) : [],
    [decks, practice.cards, practice.edits, history],
  )
  function saveRound(next, setup = false) {
    audio.stop()
    if (!updatePractice({ ...practice, round: next })) return
    setPlanning(setup)
    window.scrollTo(0, 0)
  }
  function plan() {
    saveRound({ ...pauseRound(round), paused: true }, true)
  }
  function start(pool, count, settings) {
    saveRound({ ...makeRound(pool, count, history, settings), owner: id })
  }
  function retry(lastRound) {
    const failed = lastRound.results.filter((r) => !r.correct)
    const used = new Set()
    const pool = []
    for (const result of failed) {
      const variants = bank.filter((q) => q.deckId === result.deckId && q.index === result.index &&
        q.type === result.type && !q.disabled && !used.has(q.key))
      const item = variants.find((q) => q.key !== result.key) ?? variants[0]
      if (!item) continue
      used.add(item.key)
      pool.push(item)
    }
    if (pool.length) start(pool, pool.length, { order: 'adaptive', feedback: round.feedback })
    else plan()
  }
  useEffect(() => {
    if (!planning && round) window.scrollTo(0, 0)
  }, [planning, round?.id, round?.results.length, round?.pending])
  if (planning || !round || round.paused) return (
    <Planner {...props} bank={bank} history={history} start={start}
      resume={() => saveRound({ ...round, owner: id, paused: false, startedAt: Date.now() })} />
  )
  if (completed) return (
    <AnswerSheet {...props} round={round} plan={plan} retry={retry} />
  )
  return (
    <ActiveChoice {...props} round={round} plan={plan}
      next={() => saveRound({ ...round, pending: false, startedAt: Date.now() })} />
  )
}
