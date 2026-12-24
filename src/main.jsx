import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react'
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
  prefix,
  read,
  readCustomDecks,
  removeDeckProgress,
  save,
} from './library.js'
import { normalizeDeck } from './material.js'
import { createPrompt } from './prompt.js'
import masterPrompt from './data/master-prompt.md?raw'
import gsatPrompt from './data/gsat5-prompt.md?raw'
import gsatExample from './data/gsat5-example.json'
import { hasGoals } from './goals.js'
import { blankPractice, pauseRound, withoutDeck } from './contrast.js'
import { quizPrompt } from './contrastPrompt.js'
import { defaultCardFilter, filterCards, nextAfterReview, reviewLabels } from './cardFilter.js'
import { CardFilter, IndexList, Study } from './Study.jsx'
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
const prompts = {
  standard: createPrompt(masterPrompt),
  gsat5: createPrompt(gsatPrompt + '\n\n格式範例\n\n' + JSON.stringify(gsatExample, null, 2)),
}

function loadPromptValue(key, fallback) {
  try {
    const saved = read(key, null)
    if (typeof saved === 'string') return saved
  } catch {
    // Use the included example if browser storage is unavailable.
  }
  return fallback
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
  const cardFilter = progress.cardFilter ?? defaultCardFilter
  const [previewIndex, setPreviewIndex] = useState(null)
  const studyIndex = previewIndex ?? progress.index
  const { marks, status } = cardFilter
  const filtered = marks.length > 0 || status !== 'all'
  const cards = useMemo(() => filterCards(deck.words, marks, status, new Set(progress.reviewed)),
    [deck.words, marks, status, progress.reviewed])
  const [settings, setSettings] = useState(initial.settings)
  const [preset, setPreset] = useState(() =>
    loadPromptValue('promptPreset', '') === 'gsat5' ? 'gsat5' : 'standard',
  )
  const [supplements, setSupplements] = useState(() => ({
    standard: loadPromptValue('promptSupplement', prompts.standard.defaultSupplement),
    gsat5: loadPromptValue('gsat5Supplement', prompts.gsat5.defaultSupplement),
  }))
  function choosePreset(value) {
    setPreset(value)
    persist('promptPreset', value)
  }
  const targeted = hasGoals(deck)
  const [page, setPage] = useState(() => window.location.hash === '#listening' ? 'listening' : 'study')
  const [dialog, setDialog] = useState('')
  const [practice, setPractice] = useState(() => {
    try {
      const saved = read('contrast', null)
      if (saved?.cards && saved.edits && Array.isArray(saved.attempts)) return saved
      return blankPractice
    } catch {
      return blankPractice
    }
  })
  function updatePractice(next) {
    let latest
    try {
      latest = read('contrast', null)
    } catch {
      notify('辨析紀錄暫時無法讀取，請檢查本機儲存。')
      return false
    }
    if (latest && latest.revision !== practice.revision) {
      setPractice(latest)
      notify('另一個分頁已更新辨析紀錄，請核對目前進度後再操作。')
      return false
    }
    const record = { ...next, revision: (practice.revision ?? 0) + 1 }
    if (!persist('contrast', record)) return false
    setPractice(record)
    notify('')
    return true
  }
  const [notice, notify] = useState(initial.error || '')
  const [storeFailed, setStoreFailed] = useState(!!initial.error)
  const audio = useSpeech(settings, notify)
  function pausePractice() {
    const round = pauseRound(practice.round)
    if (round !== practice.round) updatePractice({ ...practice, round })
  }
  useEffect(() => {
    if (!practice.round || practice.round.paused || practice.round.pending) return
    function pauseHidden() {
      if (document.hidden) pausePractice()
    }
    document.addEventListener('visibilitychange', pauseHidden)
    window.addEventListener('pagehide', pausePractice)
    return () => {
      document.removeEventListener('visibilitychange', pauseHidden)
      window.removeEventListener('pagehide', pausePractice)
    }
  }, [practice])
  useEffect(() => {
    function syncPractice(event) {
      if (event.key !== prefix + 'contrast') return
      try {
        setPractice(read('contrast', null) ?? blankPractice)
      } catch {
        notify('無法同步其他分頁的辨析紀錄。')
      }
    }
    window.addEventListener('storage', syncPractice)
    return () => window.removeEventListener('storage', syncPractice)
  }, [])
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
  function go(index, next = progress) {
    if (index < 0 || index >= deck.words.length) return
    setPreviewIndex(null)
    audio.stop()
    if (index !== progress.index) audio.warmCard()
    updateProgress({
      ...next, index,
      visits: { ...next.visits, [index]: Date.now() },
    })
    if (page !== 'study') window.scrollTo(0, 0)
    setPage('study')
    setDialog('')
  }
  function applyCardFilter(selected, rows) {
    const next = { ...progress, cardFilter: selected }
    if (!selected.marks.length && selected.status === 'all') {
      updateProgress({ ...next, index: studyIndex })
      setPreviewIndex(null)
      return setDialog('')
    }
    if (page === 'quiz') pausePractice()
    const current = rows.find((row) => row.index === studyIndex)
    go((current ?? rows[0]).index, next)
  }
  function toggleReviewed() {
    const index = studyIndex
    const reviewed = progress.reviewed ?? []
    const next = {
      ...progress,
      visits: { ...progress.visits, [index]: Date.now() },
      reviewed: reviewed.includes(index) ? reviewed.filter((i) => i !== index) : [...reviewed, index],
    }
    if (previewIndex !== null) {
      const matches = filterCards(deck.words, marks, status, new Set(next.reviewed))
      if (matches.some((row) => row.index === index)) return go(index, next)
      return updateProgress(next)
    }
    if (status === 'all') return updateProgress(next)
    go(nextAfterReview(cards, index), next)
  }
  const cardIndex = {
    cards, index: studyIndex, saved: progress.saved, onSelect: go,
    closePreview: () => {
      audio.stop()
      setPreviewIndex(null)
    },
    filtered, openFilter: () => setDialog('filter'),
  }
  function activateDeck(d, next = loadProgress(d.id, d.data.words.length), preview = null) {
    setPreviewIndex(preview)
    audio.stop()
    setId(d.id)
    persist('active', d.id)
    setProgress(next)
    if (page !== 'study') window.scrollTo(0, 0)
    setPage('study')
  }
  function selectDeck(d) {
    if (page === 'quiz') pausePractice()
    activateDeck(d)
    setDialog('')
  }
  function openLinkedWord(deckId, index) {
    const deck = decks.find((item) => item.id === deckId)
    if (!deck || !deck.data.words[index]) return
    const loaded = deckId === id ? progress : loadProgress(deckId, deck.data.words.length)
    const { marks, status } = loaded.cardFilter ?? defaultCardFilter
    const matches = filterCards(deck.data.words, marks, status, new Set(loaded.reviewed))
      .some((row) => row.index === index)
    if (deckId === id && matches) return go(index)
    // A direct link can temporarily show a word outside this deck's saved selection.
    const next = { ...loaded, index: matches ? index : loaded.index,
      visits: { ...loaded.visits, [index]: Date.now() } }
    activateDeck(deck, next, matches ? null : index)
    persist('progress.' + deckId, next)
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
    if (metadata && target.data.mode === 'gsat5' && metadata.level !== 5)
      return '學測五級單字的 Level 必須是 5。'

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
      const round = pauseRound(practice.round)
      updatePractice(withoutDeck({ ...practice, round }, targetId))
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
    if (p !== 'study') setPreviewIndex(null)
    if (p !== page && page === 'quiz') pausePractice()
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
    bank: '追加辨析題庫',
    settings: '設定',
    import: '匯入教材',
    index: '本輪單字',
    filter: '篩選單字卡',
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
                {filtered ? cards.length + ' / ' + deck.words.length + ' 張' : deck.words.length + ' 個單字'}
              </span>
              {(filtered || deck.range) && (
                <>
                  <i />
                  <span>{filtered
                    ? [...(status === 'all' ? [] : [reviewLabels[status]]), ...marks].join('、')
                    : '編號 ' + deck.range}</span>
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
        {page === 'study' && !cards.length && previewIndex === null && (
          <section className="workspace-page review-complete" role="status">
            <h2>{status === 'unreviewed' ? '這批單字都已複習完畢' : '目前沒有符合條件的單字卡'}</h2>
            <div className="actions">
              <button className="secondary" onClick={() => applyCardFilter(defaultCardFilter)}>清除篩選</button>
              <button className="primary" onClick={cardIndex.openFilter}>調整篩選</button>
            </div>
          </section>
        )}
        {page === 'study' && (cards.length > 0 || previewIndex !== null) && (
          <Study
            deck={deck}
            deckId={id}
            practice={practice}
            updatePractice={updatePractice}
            cardIndex={cardIndex}
            targeted={targeted}
            reviewed={progress.reviewed?.includes(studyIndex) ?? false}
            toggleReviewed={toggleReviewed}
            audio={audio}
            persist={persist}
            blocked={!!dialog}
            onReview={() => changePage('review')}
            toggleSaved={() => {
              const saved = progress.saved.includes(studyIndex)
                ? progress.saved.filter((x) => x !== studyIndex)
                : [...progress.saved, studyIndex]
              updateProgress({ ...progress, saved })
            }}
          />
        )}
        {page === 'review' && (
          <Summary key={id} deck={deck} audio={audio} id={id} progress={progress}
            go={(index) => openLinkedWord(id, index)} />
        )}
        {page === 'quiz' && (
          <Quiz key={id} deck={deck} id={id} audio={audio} persist={persist}
            decks={decks} practice={practice} updatePractice={updatePractice}
            pausePractice={pausePractice}
            openWord={openLinkedWord} openBank={() => setDialog('bank')} />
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
              quizPrompt={quizPrompt(deck, id, practice)}
              settings={settings}
              audio={audio}
              preset={preset}
              choosePreset={choosePreset}
              supplement={supplements[preset]}
              updateSupplement={(text) => {
                setSupplements({ ...supplements, [preset]: text })
                return persist(preset === 'gsat5' ? 'gsat5Supplement' : 'promptSupplement', text)
              }}
              update={(next) => {
                audio.stop()
                setSettings(next)
                persist('settings', next)
              }}
            />
          )}
          {(dialog === 'import' || dialog === 'bank') && (
            <Importer
              bankOnly={dialog === 'bank'}
              deck={deck}
              id={id}
              practice={practice}
              updatePractice={updatePractice}
              onBankAdded={(message) => {
                setDialog('')
                notify(message)
              }}
              onImport={importDeck}
              preset={preset}
              choosePreset={choosePreset}
              prompt={prompts[preset].compose(supplements[preset])}
            />
          )}
          {dialog === 'filter' && (
            <CardFilter deck={deck} filter={cardFilter} reviewed={progress.reviewed}
              apply={applyCardFilter} />
          )}
          {dialog === 'index' && <IndexList {...cardIndex} />}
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
