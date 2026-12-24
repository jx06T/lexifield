import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Clipboard,
  FileInput,
  Headphones,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { parseMaterial, template } from './material.js'
import gsatExample from './data/gsat5-example.json'
import { matchesGoal } from './goals.js'
import { bankCard, cardKey, importBank } from './contrast.js'
import { contrastRules, quizPrompt } from './contrastPrompt.js'
import contrastExample from './data/contrast-example.json'
import { cardWarmupSeconds, parallelWarmupSeconds, usesParallelWarmup } from './speechWarmup.js'

export function Dialog({ title, onClose, className = '', children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current,
      focus = document.activeElement
    dialog.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = old
      focus?.focus?.({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      className={`dialog ${className}`}
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dialog-inner">
        <header>
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-button" aria-label="關閉" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

function PresetPicker({ preset, onChange }) {
  return (
    <label className="preset-picker">
      整理模式
      <select className="text-field" value={preset} onChange={(e) => onChange(e.target.value)}>
        <option value="standard">原有單字整理</option>
        <option value="gsat5">學測五級單字</option>
      </select>
    </label>
  )
}

export function Importer({
  onImport, prompt, preset, choosePreset, bankOnly, deck, id, practice, updatePractice, onBankAdded,
}) {
  const [append, setAppend] = useState(bankOnly)
  const [withQuestions, setWithQuestions] = useState(false)
  const fullPrompt = append ? quizPrompt(deck, id, practice)
    : withQuestions ? prompt + '\n\n' + contrastRules +
      '\n\n本批請輸出原教材完整 JSON，將範例的 related、questions 合併到對應 words 項目，保留原教材的 mode。'
    : prompt
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [showPrompt, setShowPrompt] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  function change(text) {
    setRaw(text)
    setPreview(null)
    setError('')
  }
  function parse() {
    try {
      if (append || /"mode"\s*:\s*"contrast"/.test(raw)) {
        setPreview({ bank: importBank(raw, deck, id, practice) })
      } else {
        setPreview(parseMaterial(raw, preset))
      }
      setError('')
    } catch (e) {
      setError(e.message)
      setPreview(null)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(fullPrompt)
      setCopied(true)
      setCopyError('')
    } catch {
      setShowPrompt(true)
      setCopyError('請選取完整提示詞手動複製。')
    }
  }
  return (
    <div className="dialog-body">
      {!bankOnly && (
        <label className="preset-picker">
          匯入方式
          <select className="text-field" value={append ? 'append' : 'new'}
            onChange={(event) => {
              setAppend(event.target.value === 'append')
              setCopied(false)
              change('')
            }}>
            <option value="new">新增教材</option>
            <option value="append">追加辨析題庫</option>
          </select>
        </label>
      )}
      {append ? (
        <p className="helper">追加至「{deck.title}」。請保留原編號和英文拼字。只新增題目與關聯，不會增加單字卡。</p>
      ) : <>
      <PresetPicker preset={preset} onChange={(value) => {
        choosePreset(value)
        change(raw)
        setCopied(false)
        setCopyError('')
      }} />
      <label className="contrast-check">
        <input type="checkbox" checked={withQuestions} onChange={(e) => {
          setWithQuestions(e.target.checked)
          setCopied(false)
        }} />
        AI 整理時一併出辨析題
      </label>
      <label htmlFor="paste">貼上教材文字或 JSON</label>
      <p className="helper">
        {preset === 'gsat5'
          ? '每批匯入一份 JSON，保留原編號與跳號。也可貼上含編號、詞義的五級講義。'
          : '可貼上含編號的講義，或貼上含有 level 的 JSON。'}
      </p>
      </>}
      {append && <label htmlFor="paste">貼上辨析題庫 JSON</label>}
      <textarea
        id="paste"
        value={raw}
        onChange={(e) => change(e.target.value)}
        placeholder={append ? '{"mode":"contrast","words":[…]}' : preset === 'gsat5'
          ? '貼上 AI 整理的 JSON，或點下方「載入 JSON 範例」試用。'
          : 'Level 4｜第十二輪：496–540\n496. Haste（n.）匆忙\n- **Haste makes waste.**\n  【欲速則不達。】（諺語）'}
      />
      <div className="link-row">
        {(!append || id === 'sample') && <button onClick={() => change(JSON.stringify(
          append ? contrastExample : preset === 'gsat5' ? gsatExample : template, null, 2,
        ))}>
          載入 JSON 範例
        </button>}
        <button onClick={copy}>
          {copied ? <Check size={15} /> : <Clipboard size={15} />}{' '}
          {copied ? '已複製完整提示詞' : '複製 AI 提示詞'}
        </button>
      </div>
      <details
        open={showPrompt}
        onToggle={(e) => setShowPrompt(e.currentTarget.open)}
      >
        <summary>查看完整提示詞</summary>
        {copyError && (
          <p className="helper" role="status">{copyError}</p>
        )}
        {showPrompt && (
          <textarea aria-label="完整提示詞" readOnly value={fullPrompt} />
        )}
      </details>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {preview?.bank && (
        <div className="preview">
          <b>{deck.title}</b>
          <p>新增 {preview.bank.added} 題 · {preview.bank.links} 組關聯 · 略過 {preview.bank.skipped} 筆重複資料</p>
          <p className="helper">已檢查選項、答案、解析與例句。請逐題核對語意是否只有一個正解。</p>
          <BankPreview cards={preview.bank.cards} deck={deck} id={id} practice={practice} />
        </div>
      )}
      {preview && !preview.bank && (
        <div className="preview">
          <b>{preview.title}</b>
          {preview.mode === 'gsat5' && (
            <p>
              學測五級單字 · {preview.batch || preview.range || '本批'}
              {preview.scanCount && ` · 掃描 ${preview.scanCount} 字`}
              {' · '}辨識 {preview.words.filter((w) => matchesGoal(w, 'recognition')).length}
              {' · '}輸出 {preview.words.filter((w) => matchesGoal(w, 'production')).length}
              {' · '}拼字 {preview.words.filter((w) => w.spelling).length}
            </p>
          )}
          <p>
            {preview.level === null ? '未指定 Level' : `Level ${preview.level}`}{' '}
            ·{' '}
            {preview.words.length} 張單字卡
            {preview.words.some((w) => w.questions || w.related) && (
              <span> · {preview.words.reduce((n, w) => n + (w.questions?.length ?? 0), 0)} 題辨析
              {' · '}{preview.words.reduce((n, w) => n + (w.related?.length ?? 0), 0)} 組關聯</span>
            )}
            {preview.mode !== 'gsat5' && ` · ${preview.sections.length} 區總整理 · ${preview.phrases.filter((p) => p.en).length} 題語塊測驗`}
          </p>
          <p>
            {preview.words
              .slice(0, 5)
              .map((w) => w.word)
              .join(' · ')}
            {preview.words.length > 5 ? ' …' : ''}
          </p>
          {preview.words.some((w) => w.questions) && <BankPreview deck={preview} />}
          {preview.phrases.some((p) => !p.en) && (
            <p>
              有 {preview.phrases.filter((p) => !p.en).length}{' '}
              組缺少英文答案，將略過這些測驗題。
            </p>
          )}
        </div>
      )}
      <div className="dialog-actions">
        {preview?.bank ? (
          <button className="primary" onClick={() => {
            if (updatePractice({ ...practice, cards: preview.bank.cards }))
              onBankAdded('已追加題庫，原字集和測驗進度已保留。')
            else setError('題庫未能儲存，請確認儲存空間。')
          }}>加入題庫</button>
        ) : preview ? (
          <button
            className="primary"
            onClick={() => {
              const message = onImport(preview)
              if (message) setError(message)
            }}
          >
            <Plus size={17} />
            加入教材
          </button>
        ) : (
          <button className="primary" disabled={!raw.trim()} onClick={parse}>
            <FileInput size={17} />
            {append ? '預覽題庫' : '預覽教材'}
          </button>
        )}
      </div>
    </div>
  )
}
function BankPreview({ cards, deck, id, practice }) {
  const items = deck.words.flatMap((word, index) => {
    const card = cards ? cards[cardKey(id, index)] : word
    if (!card?.questions) return []
    const count = cards ? bankCard(practice, id, index, word).questions?.length ?? 0 : 0
    return card.questions.slice(count).map((q) => ({ ...q, word: word.word }))
  })
  return items.map((q) => (
    <details key={q.prompt} className="record-item">
      <summary>{q.word} · {q.prompt}</summary>
      <p>{q.meaning}{q.usage && ' · ' + q.usage}</p>
      {q.options.map((o) => <p key={o.text}>
        <strong>{o.text === q.answer && '✓ '}{o.text}</strong>　{o.reason}
      </p>)}
    </details>
  ))
}
const systemVoiceLabel = '依口音使用系統語音'

function VoicePicker({ voices, value, onChange }) {
  const [query, setQuery] = useState('')
  const details = useRef(null)
  const trigger = useRef(null)
  const englishVoices = voices.filter((voice) => /^en(?:-|$)/i.test(voice.lang))
  const selected = englishVoices.find((voice) => voice.voiceURI === value)
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = englishVoices.filter((voice) => {
    const searchable = (voice.name + ' ' + voice.lang).toLowerCase()
    return terms.every((term) => searchable.includes(term))
  })

  function choose(voiceURI) {
    onChange(voiceURI)
    setQuery('')
    details.current.open = false
    trigger.current.focus({ preventScroll: true })
  }

  function option(voiceURI, name, lang) {
    return (
      <li key={voiceURI}>
        <button
          type="button"
          aria-pressed={value === voiceURI}
          onClick={() => choose(voiceURI)}
        >
          <span className="voice-label">
            {name}
            {lang && <small>{lang}</small>}
          </span>
          {value === voiceURI && <Check size={16} aria-hidden="true" />}
        </button>
      </li>
    )
  }

  return (
    <section className="voice-picker" aria-labelledby="voice-picker-heading">
      <h3 id="voice-picker-heading">朗讀語音</h3>
      <details ref={details}>
        <summary ref={trigger}>
          <span className="voice-label">
            {selected?.name ||
              (value ? '已選語音目前無法使用' : systemVoiceLabel)}
            {selected && <small>{selected.lang}</small>}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="voice-menu">
          <div className="search-box voice-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="搜尋語音"
              placeholder="名稱或代碼，如 en-US"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <ul className="voice-options" aria-label="語音搜尋結果">
            {!terms.length && option('', systemVoiceLabel)}
            {matches.map((voice) =>
              option(voice.voiceURI, voice.name, voice.lang),
            )}
          </ul>
          {!matches.length && (
            <p className="helper voice-empty" role="status">
              {terms.length
                ? '沒有符合的語音。'
                : '此裝置目前沒有列出可選的英文語音。'}
            </p>
          )}
        </div>
      </details>
    </section>
  )
}

function SpeechSettings({ settings, update, audio }) {
  const sampleText = 'Haste makes waste.'
  const tryingVoice = audio.playing === sampleText
  let warmupOption = settings.warmupSeconds
  if (settings.warmupMode === 'card') warmupOption = 'card'
  else if (usesParallelWarmup(settings)) warmupOption = 'parallel'

  function updateWarmup(value) {
    let warmupSeconds
    let warmupMode = value
    if (value === 'card') warmupSeconds = cardWarmupSeconds
    else if (value === 'parallel') warmupSeconds = parallelWarmupSeconds
    else {
      warmupSeconds = Number(value)
      warmupMode = 'before'
    }
    update({
      ...settings,
      warmupSeconds,
      warmupMode,
    })
  }

  return (
    <div className="dialog-body settings">
      <label>
        英文口音
        <select
          value={settings.lang}
          onChange={(e) =>
            update({ ...settings, lang: e.target.value, voice: '' })
          }
        >
          <option value="en-US">美式英文</option>
          <option value="en-GB">英式英文</option>
          <option value="en-AU">澳洲英文</option>
        </select>
      </label>
      <VoicePicker
        voices={audio.voices}
        value={settings.voice}
        onChange={(voice) => update({ ...settings, voice })}
      />
      <label>
        <span className="between">
          語速 <b>{Number(settings.rate).toFixed(1)}×</b>
        </span>
        <input
          aria-label="語速"
          type="range"
          min="0.5"
          max="1.5"
          step="0.1"
          value={settings.rate}
          onChange={(e) =>
            update({ ...settings, rate: Number(e.target.value) })
          }
        />
      </label>
      <div>
        <label>
          藍牙耳機暖機音
          <select
            value={warmupOption}
            onChange={(e) => updateWarmup(e.target.value)}
            aria-describedby="warmup-hint"
          >
            <option value="0">關閉</option>
            <option value="card">換卡時暖機</option>
            <option value="parallel">同步暖機（立即朗讀）</option>
            <option value="0.1">先暖機 0.1 秒</option>
            <option value="0.2">0.2 秒</option>
            <option value="0.3">0.3 秒</option>
            <option value="0.5">0.5 秒</option>
            <option value="1">1 秒</option>
            <option value="1.5">1.5 秒</option>
            <option value="2">2 秒</option>
          </select>
        </label>
        <p id="warmup-hint" className="helper mt-1.5">
          {warmupOption === 'card'
            ? '換到新單字時會先播短提示音。閒置較久再點朗讀時，會補一次暖機。'
            : '同步暖機會在點擊時同時啟動提示音和朗讀。若耳機仍漏掉開頭，可選先暖機。'}
        </p>
      </div>
      <p className="helper">
        {audio.supported
          ? '語音選項依裝置而異。設定會保存在這個瀏覽器。'
          : '此瀏覽器未提供朗讀功能。'}
      </p>
      <button
        disabled={!audio.supported}
        className="primary"
        onClick={() => audio.speak(sampleText)}
      >
        <Headphones size={17} />
        {tryingVoice ? '停止試聽' : '試聽語音'}
      </button>
    </div>
  )
}

const settingsSections = [
  ['speech', '朗讀'],
  ['prompt', 'AI 提示詞'],
  ['contrast', '辨析出題'],
]

function PromptSettings({ preset, choosePreset, supplement, updateSupplement }) {
  const [saveFailed, setSaveFailed] = useState(false)
  return (
    <div className="dialog-body prompt-settings">
      <PresetPicker preset={preset} onChange={choosePreset} />
      <label htmlFor="prompt-supplement">教材補充</label>
      <p className="helper" id="prompt-supplement-help">
        {preset === 'gsat5'
          ? '填寫這批的掃描範圍、名稱或標記整理原則。五級補充會獨立儲存，匯入時可複製完整提示詞。'
          : '可自由填寫每輪範圍、輪次和名稱規則，內容會自動保存在這個瀏覽器。'}
      </p>
      <textarea
        id="prompt-supplement"
        aria-describedby="prompt-supplement-help"
        value={supplement}
        rows={10}
        onChange={(event) =>
          setSaveFailed(!updateSupplement(event.target.value))
        }
      />
      {saveFailed && (
        <p className="error" role="alert">瀏覽器無法儲存這次修改。</p>
      )}
    </div>
  )
}

export function Settings({
  quizPrompt,
  preset,
  choosePreset,
  settings,
  update,
  audio,
  supplement,
  updateSupplement,
}) {
  const [section, setSection] = useState('speech')
  return (
    <>
      <nav className="settings-nav" aria-label="設定分類">
        {settingsSections.map(([id, label]) => (
          <button
            key={id}
            aria-pressed={section === id}
            onClick={() => {
              if (id !== section) audio.stop()
              setSection(id)
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {section === 'contrast' ? (
        <div className="dialog-body">
          <label htmlFor="contrast-prompt">辨析出題提示詞</label>
          <p className="helper">含目前字集的編號、詞義、例句與誤選字。可調整本次出題範圍，再交給 AI 產生新題。</p>
          <textarea id="contrast-prompt" rows={12} defaultValue={quizPrompt} />
          <button className="primary" onClick={async (event) => {
            const button = event.currentTarget
            try {
              await navigator.clipboard.writeText(document.getElementById('contrast-prompt').value)
              button.textContent = '已複製出題提示詞'
            } catch {
              document.getElementById('contrast-prompt').select()
              button.textContent = '請手動複製已選取的文字'
            }
          }}>複製出題提示詞</button>
        </div>
      ) : section === 'speech' ? (
        <SpeechSettings settings={settings} update={update} audio={audio} />
      ) : (
        <PromptSettings
          key={preset}
          preset={preset}
          choosePreset={choosePreset}
          supplement={supplement}
          updateSupplement={updateSupplement}
        />
      )}
    </>
  )
}
