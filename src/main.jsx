import React, { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  BookOpenText,
  ChevronsUpDown,
  GraduationCap,
  HardDrive,
  Headphones,
  LayoutGrid,
  Layers2,
  LibraryBig,
  List,
  Plus,
  SlidersHorizontal,
  Sprout,
  X,
} from 'lucide-react'
import { Dialog, Importer, Settings } from './Dialogs.jsx'
import { DeckManager } from './DeckManager.jsx'
import { Quiz } from './Quiz.jsx'
import {
  loadLibrary,
  loadProgress,
  read,
  readCustomDecks,
  removeDeckProgress,
  save,
} from './library.js'
import { normalizeDeck } from './material.js'
import { createPrompt } from './prompt.js'
import masterPrompt from './data/master-prompt.md?raw'
import { IndexList, Study } from './Study.jsx'
import { Summary } from './Review.jsx'
import { useSpeech } from './Speech.jsx'
import './styles.css'

const tabs = [
  ['study', '單字卡', Layers2],
  ['review', '總整理', BookOpenText],
  ['quiz', '回想測驗', GraduationCap],
  ['listening', '單字錄音', Headphones],
]
const Listening = lazy(() => import('./Listening.jsx'))
const promptTemplate = createPrompt(masterPrompt)

function loadPromptSupplement() {
  try {
    const saved = read('promptSupplement', null)
    if (typeof saved === 'string') return saved
  } catch {
    // Use the included example if browser storage is unavailable.
  }
  return promptTemplate.defaultSupplement
}

function ModeNavigation({ page, onChange, children }) {
  return (
    <nav aria-label="學習模式">
      {tabs.map(([key, label, Icon]) => (
        <button
          key={key}
          aria-current={page === key ? 'page' : undefined}
          onClick={() => onChange(key)}
        >
          <Icon size={18} />
          {label}
        </button>
      ))}
      {children}
    </nav>
  )
}

function App() {
  const [initial] = useState(loadLibrary)
  const [decks, setDecks] = useState(initial.decks)
  const [id, setId] = useState(initial.id)
  const deck = decks.find((d) => d.id === id).data
  const [progress, setProgress] = useState(() =>
    loadProgress(id, deck.words.length),
  )
  const [settings, setSettings] = useState(initial.settings)
  const [promptSupplement, setPromptSupplement] = useState(loadPromptSupplement)
  const [page, setPage] = useState(() => window.location.hash === '#listening' ? 'listening' : 'study')
  const [dialog, setDialog] = useState('')
  const [notice, notify] = useState(initial.error || '')
  const [storeFailed, setStoreFailed] = useState(!!initial.error)
  const audio = useSpeech(settings, notify)
  useEffect(() => {
    if (page === 'listening' && window.location.hash !== '#listening') {
      window.history.replaceState(null, '', '#listening')
    } else if (page !== 'listening' && window.location.hash === '#listening') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [page])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(''), 7000)
      return () => clearTimeout(t)
    }
  }, [notice])
  function persist(key, value) {
    try {
      save(key, value)
      setStoreFailed(false)
      return true
    } catch {
      setStoreFailed(true)
      notify('本機儲存失敗，請確認瀏覽器可儲存資料且空間足夠。')
      return false
    }
  }
  function updateProgress(next) {
    setProgress(next)
    persist('progress.' + id, next)
  }
  function go(index) {
    if (index < 0 || index >= deck.words.length) return
    audio.stop()
    updateProgress({ ...progress, index })
    if (page !== 'study') window.scrollTo(0, 0)
    setPage('study')
    setDialog('')
  }
  function activateDeck(d) {
    audio.stop()
    setId(d.id)
    persist('active', d.id)
    setProgress(loadProgress(d.id, d.data.words.length))
    if (page !== 'study') window.scrollTo(0, 0)
    setPage('study')
  }
  function selectDeck(d) {
    activateDeck(d)
    setDialog('')
  }
  function updateDeck(targetId, metadata) {
    let custom
    try {
      custom = readCustomDecks()
    } catch {
      return '本機字集無法讀取。請先檢查瀏覽器儲存設定。'
    }
    const target = custom.find((round) => round.id === targetId)
    if (!target) return '找不到這輪字集，請重新開啟字集管理。'

    const deleting = metadata === null
    const next = deleting
      ? custom.filter((round) => round.id !== targetId)
      : custom.map((round) =>
          round.id === targetId
            ? { ...round, data: normalizeDeck({ ...round.data, ...metadata }) }
            : round,
        )
    if (!persist('decks', next)) return '無法儲存這次變更，請稍後再試。'
    const available = [decks[0], ...next]
    setDecks(available)
    if (!available.some((round) => round.id === id)) activateDeck(available[0])
    if (deleting) {
      try {
        removeDeckProgress(targetId)
      } catch {
        notify('字集已刪除，部分舊紀錄暫時無法清除。')
      }
    }
    return ''
  }
  function importDeck(data) {
    let custom
    try {
      custom = readCustomDecks()
    } catch {
      return '本機教材無法讀取。請先檢查瀏覽器儲存設定。'
    }
    const existing = [decks[0], ...custom].find(
      (d) => JSON.stringify(d.data) === JSON.stringify(data),
    )
    if (existing) {
      setDecks([decks[0], ...custom])
      selectDeck(existing)
      notify('已開啟相同教材，保留原有進度。')
      return
    }
    const d = {
      id:
        globalThis.crypto?.randomUUID?.() ||
        String(Date.now()) + '-' + Math.random().toString(36).slice(2),
      data,
    }
    if (!persist('decks', [...custom, d]))
      return '教材未能儲存，貼上的內容仍在此處。'
    setDecks([decks[0], ...custom, d])
    selectDeck(d)
    notify('教材已加入本機。')
  }
  function changePage(p) {
    audio.stop()
    if (p !== page) window.scrollTo(0, 0)
    setPage(p)
    setDialog('')
  }
  function close() {
    audio.stop()
    setDialog('')
  }
  const titles = {
    settings: '設定',
    import: '匯入教材',
    index: '本輪單字',
    decks: '字集管理',
    menu: '學習選單',
  }
  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-icon">
              <BookOpen size={29} />
              <Sprout className="sprout" size={13} />
            </span>
            <span>詞野</span>
            <i>Lexifield</i>
          </div>
          <div className="desktop-navigation">
            <ModeNavigation page={page} onChange={changePage} />
          </div>
          <div className="header-actions">
            <button
              aria-label="設定"
              className="setting-button"
              onClick={() => setDialog('settings')}
            >
              <SlidersHorizontal size={17} />
              <span>設定</span>
            </button>
            <button
              className="primary import-button"
              onClick={() => setDialog('import')}
            >
              <Plus size={17} />
              匯入教材
            </button>
          </div>
        </div>
      </header>
      <main className={page === 'study' ? 'shell study-shell' : 'shell'}>
        {page !== 'listening' && <section className="cover" aria-label="目前教材">
          <div className="cover-copy">
            <button
              aria-label="管理字集"
              className="deck-picker"
              onClick={() => setDialog('decks')}
            >
              <LibraryBig size={14} />
              <span>管理字集</span>
              <ChevronsUpDown size={13} />
            </button>
            <h1>
              {deck.title.split(/[｜|]/).map((part, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <span className="title-divider">/</span>}
                  {part}
                </React.Fragment>
              ))}
            </h1>
            <div className="cover-meta">
              <span>
                <Layers2 size={16} />
                {deck.words.length} 個單字
              </span>
              {deck.range && (
                <>
                  <i />
                  <span>編號 {deck.range}</span>
                </>
              )}
            </div>
            <span className="local-status">
              <HardDrive size={13} />
              {storeFailed ? '儲存異常' : '本機儲存'}
            </span>
            <div className="cover-actions">
              <button
                aria-label="設定"
                onClick={() => setDialog('settings')}
              >
                <SlidersHorizontal size={18} />
              </button>
              <button aria-label="匯入教材" onClick={() => setDialog('import')}>
                <Plus size={21} />
              </button>
            </div>
          </div>
        </section>}
        {page === 'study' && (
          <Study
            deck={deck}
            deckId={id}
            index={progress.index}
            saved={progress.saved}
            go={go}
            audio={audio}
            persist={persist}
            blocked={!!dialog}
            onReview={() => changePage('review')}
            toggleSaved={() => {
              const saved = progress.saved.includes(progress.index)
                ? progress.saved.filter((x) => x !== progress.index)
                : [...progress.saved, progress.index]
              updateProgress({ ...progress, saved })
            }}
          />
        )}
        {page === 'review' && <Summary key={id} deck={deck} audio={audio} />}
        {page === 'quiz' && (
          <Quiz key={id} deck={deck} id={id} audio={audio} persist={persist} />
        )}
        {page === 'listening' && (
          <Suspense fallback={<p className="listening-loading">載入錄音索引…</p>}>
            <Listening onBack={() => changePage('study')} />
          </Suspense>
        )}
      </main>
      <button
        className="study-menu-trigger"
        aria-label="開啟學習選單"
        aria-haspopup="dialog"
        aria-expanded={dialog === 'menu'}
        onClick={() => setDialog('menu')}
      >
        <LayoutGrid size={20} aria-hidden="true" />
      </button>
      {dialog && (
        <Dialog
          key={dialog}
          title={titles[dialog]}
          className={dialog === 'menu' ? 'study-menu' : ''}
          onClose={close}
        >
          {dialog === 'menu' && (
            <ModeNavigation page={page} onChange={changePage}>
              {page !== 'listening' && (
                <button onClick={() => setDialog('index')}>
                  <List size={18} />
                  單字索引
                </button>
              )}
              <button onClick={() => setDialog('decks')}>
                <LibraryBig size={18} />
                字集管理
              </button>
            </ModeNavigation>
          )}
          {dialog === 'settings' && (
            <Settings
              settings={settings}
              audio={audio}
              supplement={promptSupplement}
              updateSupplement={(text) => {
                setPromptSupplement(text)
                return persist('promptSupplement', text)
              }}
              update={(next) => {
                audio.stop()
                setSettings(next)
                persist('settings', next)
              }}
            />
          )}
          {dialog === 'import' && (
            <Importer
              onImport={importDeck}
              prompt={promptTemplate.compose(promptSupplement)}
            />
          )}
          {dialog === 'index' && (
            <IndexList
              deck={deck}
              index={progress.index}
              saved={progress.saved}
              onSelect={go}
            />
          )}
          {dialog === 'decks' && (
            <DeckManager
              decks={decks}
              activeId={id}
              onOpen={selectDeck}
              onImport={() => setDialog('import')}
              onSave={updateDeck}
              onDelete={(targetId) => updateDeck(targetId, null)}
            />
          )}
        </Dialog>
      )}
      {!!notice && (
        <div className="toast" role="status">
          {notice}
          <button aria-label="關閉提示" onClick={() => notify('')}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)

if (import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js', { updateViaCache: 'none' })
    .catch((error) => console.warn('Service worker registration failed:', error))
}
