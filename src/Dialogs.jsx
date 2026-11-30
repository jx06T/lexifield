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

export function Importer({ onImport, prompt }) {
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
      setPreview(parseMaterial(raw))
      setError('')
    } catch (e) {
      setError(e.message)
      setPreview(null)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      setCopyError('')
    } catch {
      setShowPrompt(true)
      setCopyError('請選取完整提示詞手動複製。')
    }
  }
  return (
    <div className="dialog-body">
      <label htmlFor="paste">貼上教材文字或 JSON</label>
      <p className="helper">
        可貼上含編號的講義，或貼上含有 level 的 JSON。
      </p>
      <textarea
        id="paste"
        value={raw}
        onChange={(e) => change(e.target.value)}
        placeholder={
          'Level 4｜第十二輪：496–540\n496. Haste（n.）匆忙\n- **Haste makes waste.**\n  【欲速則不達。】（諺語）'
        }
      />
      <div className="link-row">
        <button onClick={() => change(JSON.stringify(template, null, 2))}>
          載入 JSON 範例
        </button>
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
          <textarea aria-label="完整提示詞" readOnly value={prompt} />
        )}
      </details>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <div className="preview">
          <b>{preview.title}</b>
          <p>
            {preview.level === null ? '未指定 Level' : `Level ${preview.level}`}{' '}
            ·{' '}
            {preview.words.length} 張單字卡 · {preview.sections.length} 區總整理
            · {preview.phrases.filter((p) => p.en).length} 題語塊測驗
          </p>
          <p>
            {preview.words
              .slice(0, 5)
              .map((w) => w.word)
              .join(' · ')}
            {preview.words.length > 5 ? ' …' : ''}
          </p>
          {preview.phrases.some((p) => !p.en) && (
            <p>
              有 {preview.phrases.filter((p) => !p.en).length}{' '}
              組缺少英文答案，將略過這些測驗題。
            </p>
          )}
        </div>
      )}
      <div className="dialog-actions">
        {preview ? (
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
            預覽教材
          </button>
        )}
      </div>
    </div>
  )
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
            value={settings.warmupSeconds}
            onChange={(e) =>
              update({ ...settings, warmupSeconds: Number(e.target.value) })
            }
            aria-describedby="warmup-hint"
          >
            <option value="0">關閉</option>
            <option value="0.1">0.1 秒</option>
            <option value="0.2">0.2 秒</option>
            <option value="0.3">0.3 秒</option>
            <option value="0.5">0.5 秒</option>
            <option value="1">1 秒</option>
            <option value="1.5">1.5 秒</option>
            <option value="2">2 秒</option>
          </select>
        </label>
        <p id="warmup-hint" className="helper mt-1.5">
          朗讀前先放一段低音量提示音，讓閒置的耳機有時間開始播放。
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
]

function PromptSettings({ supplement, updateSupplement }) {
  const [saveFailed, setSaveFailed] = useState(false)
  return (
    <div className="dialog-body prompt-settings">
      <label htmlFor="prompt-supplement">教材補充</label>
      <p className="helper" id="prompt-supplement-help">
        可自由填寫每輪範圍、輪次和名稱規則，內容會自動保存在這個瀏覽器。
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
      {section === 'speech' ? (
        <SpeechSettings settings={settings} update={update} audio={audio} />
      ) : (
        <PromptSettings
          supplement={supplement}
          updateSupplement={updateSupplement}
        />
      )}
    </>
  )
}
