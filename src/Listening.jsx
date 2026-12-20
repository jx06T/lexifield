import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Headphones,
  HardDrive,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react'
import { read, save } from './library.js'
import { adjacentCueTimes, cueIndexAt, formatTime, formatTranscriptSpacing, recordingRange, searchRecordings } from './listening.js'
import recordings from './data/level5-listening.json'

const storageKey = 'listening.level5'
const minRate = 0.75
const maxRate = 2.5
const rateStep = 0.05
const totalMinutes = Math.round(recordings.reduce((total, track) => total + track.duration, 0) / 60)

function loadListening() {
  let saved
  try {
    saved = read(storageKey, null)
  } catch {
    // Start at the first recording if the saved state cannot be read.
  }
  const positions = {}
  for (const track of recordings) {
    const time = saved?.positions?.[track.id]
    if (Number.isFinite(time)) positions[track.id] = Math.max(0, Math.min(time, track.duration))
  }
  return {
    activeId: recordings.find((track) => track.id === saved?.activeId)?.id ?? recordings[0].id,
    positions,
    rate: Number.isFinite(saved?.rate) && saved.rate >= minRate && saved.rate <= maxRate
      ? Math.round(saved.rate * 20) / 20
      : 1,
  }
}

const TranscriptLines = memo(function TranscriptLines({ cues, activeIndex, following, onBrowse, onSeek, ready }) {
  const scrollArea = useRef(null)
  const activeLine = useRef(null)
  const lastCentered = useRef(-1)
  const lines = useMemo(() => cues.map(([start, , text]) => ({ start, text: formatTranscriptSpacing(text) })), [cues])

  useLayoutEffect(() => {
    const area = scrollArea.current
    const line = activeLine.current
    if (!following) {
      lastCentered.current = -1
      return
    }
    if (!line) {
      area.scrollTo({ top: 0, behavior: 'auto' })
      lastCentered.current = -1
      return
    }
    const top = area.scrollTop + line.getBoundingClientRect().top - area.getBoundingClientRect().top
      - (area.clientHeight - line.offsetHeight) / 2
    const adjacent = lastCentered.current >= 0 && Math.abs(activeIndex - lastCentered.current) <= 1
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    area.scrollTo({ top, behavior: adjacent && !reducedMotion ? 'smooth' : 'auto' })
    lastCentered.current = activeIndex
  }, [activeIndex, following])

  return (
    <div
      ref={scrollArea}
      className="transcript-lines"
      role="region"
      aria-label="逐句字幕"
      tabIndex={0}
      onWheel={onBrowse}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onBrowse()
      }}
      onTouchMove={onBrowse}
      onScroll={() => {
        if (!following) onBrowse()
      }}
      onKeyDown={(event) => {
        if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) onBrowse()
      }}
    >
      {lines.map(({ start, text }, index) => (
        <button
          key={start}
          ref={index === activeIndex ? activeLine : undefined}
          className="transcript-line"
          aria-current={index === activeIndex ? 'true' : undefined}
          tabIndex={index === Math.max(0, activeIndex) ? 0 : -1}
          disabled={!ready}
          onClick={() => onSeek(start)}
        >
          {text}
        </button>
      ))}
    </div>
  )
})

function RecordingPlayer({ track, request, rate, onRate, onPosition }) {
  const player = useRef(null)
  const followTimer = useRef(null)
  const pending = useRef(request.at)
  const lastSaved = useRef(request.at)
  const [time, setTime] = useState(request.at)
  const [duration, setDuration] = useState(track.duration)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [following, setFollowing] = useState(true)
  const [error, setError] = useState('')

  const resumeFollowing = useCallback(() => {
    clearTimeout(followTimer.current)
    setFollowing(true)
  }, [])

  const browseTranscript = useCallback(() => {
    setFollowing(false)
    clearTimeout(followTimer.current)
    if (player.current && !player.current.paused) {
      followTimer.current = setTimeout(() => {
        if (player.current && !player.current.paused) setFollowing(true)
      }, 3000)
    }
  }, [])

  useEffect(() => () => clearTimeout(followTimer.current), [])

  function applySeek() {
    const media = player.current
    if (!media || media.readyState < 1) return
    setReady(true)
    if (Number.isFinite(media.duration)) setDuration(media.duration)
    if (pending.current === null) return
    const target = Math.min(pending.current, media.duration)
    if (!Number.isFinite(target)) return
    media.currentTime = target
    pending.current = null
    setTime(target)
  }

  useEffect(() => {
    pending.current = request.at
    lastSaved.current = request.at
    setTime(request.at)
    resumeFollowing()
    applySeek()
  }, [request, resumeFollowing])

  useEffect(() => {
    player.current.playbackRate = rate
  }, [rate])

  useEffect(() => {
    const media = player.current
    function flush() {
      if (media.readyState >= 1 && pending.current === null) {
        onPosition(track.id, media.currentTime)
      }
    }
    function onVisibility() {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      flush()
      media.pause()
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [track.id, onPosition])

  function readPosition(event, force = false) {
    if (pending.current !== null) return
    const media = event.currentTarget
    if (media.readyState >= 1) setReady(true)
    const current = media.currentTime
    setTime(current)
    if (force || Math.abs(lastSaved.current - current) >= 1) {
      lastSaved.current = current
      onPosition(track.id, current)
    }
  }

  const seek = useCallback((target) => {
    const media = player.current
    if (target === null || !Number.isFinite(media.duration)) return
    const position = Math.max(0, Math.min(media.duration, target))
    media.currentTime = position
    setTime(position)
    resumeFollowing()
  }, [resumeFollowing])

  function skip(seconds) {
    seek(player.current.currentTime + seconds)
  }

  function jumpToSentence(direction) {
    seek(adjacentCueTimes(track.cues, player.current.currentTime)[direction])
  }

  async function togglePlayback() {
    const media = player.current
    if (!media.paused) {
      media.pause()
      return
    }
    try {
      await media.play()
      setError('')
    } catch (error) {
      if (error.name !== 'AbortError') setError('無法播放錄音，請確認網路連線後再試。')
    }
  }

  const activeIndex = cueIndexAt(track.cues, time + 0.01)
  const sentences = adjacentCueTimes(track.cues, time)

  return (
    <section className="listening-panel recording-player" aria-label="錄音播放器">
      <div className="recording-title">
        <span className="recording-icon"><Headphones size={25} /></span>
        <div>
          <p>目前錄音 · 第 {recordings.indexOf(track) + 1} 段</p>
          <h2>#{recordingRange(track)}</h2>
        </div>
      </div>
      <audio
        ref={player}
        preload="metadata"
        src={`${import.meta.env.BASE_URL}recordings/${track.file}`}
        onLoadedMetadata={() => {
          setError('')
          player.current.playbackRate = rate
          applySeek()
        }}
        onCanPlay={applySeek}
        onTimeUpdate={readPosition}
        onSeeked={(event) => readPosition(event, true)}
        onPlay={() => {
          setPlaying(true)
          resumeFollowing()
        }}
        onPause={(event) => {
          setPlaying(false)
          readPosition(event, true)
        }}
        onEnded={(event) => {
          setPlaying(false)
          readPosition(event, true)
        }}
        onError={() => {
          setPlaying(false)
          setError('無法載入錄音，請確認網路連線後再試。')
        }}
      />
      {error && <p className="listening-error" role="alert">{error}</p>}
      <div className="recording-timeline">
        <input
          type="range"
          aria-label="播放進度"
          aria-valuetext={`${formatTime(time)} / ${formatTime(duration)}`}
          min={0}
          max={duration}
          step={0.01}
          value={Math.min(time, duration)}
          disabled={!ready}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <div className="recording-timeline-meta">
          <time>{formatTime(time)}</time>
          <label className="recording-volume">
            <Volume2 size={15} />
            <input
              type="range"
              aria-label="音量"
              min={0}
              max={1}
              step={0.05}
              defaultValue={1}
              onChange={(event) => { player.current.volume = Number(event.target.value) }}
            />
          </label>
          <time>{formatTime(duration)}</time>
        </div>
      </div>
      <div className="recording-rate">
        <div className="recording-rate-heading">
          <label htmlFor="recording-speed">播放速度</label>
          <output htmlFor="recording-speed">{rate.toFixed(2)}×</output>
        </div>
        <div className="recording-rate-controls">
          <button
            type="button"
            className="secondary"
            aria-label="減慢 0.05 倍"
            disabled={rate <= minRate}
            onClick={() => onRate(Math.round((rate - rateStep) * 100) / 100)}
          >
            <Minus size={18} />
          </button>
          <div className="recording-rate-slider">
            <input
              id="recording-speed"
              type="range"
              min={minRate}
              max={maxRate}
              step={rateStep}
              value={rate}
              aria-valuetext={`${rate.toFixed(2)} 倍`}
              onChange={(event) => onRate(Number(event.target.value))}
            />
            <div className="recording-rate-limits" aria-hidden="true">
              <span>{minRate}×</span>
              <span>{maxRate}×</span>
            </div>
          </div>
          <button
            type="button"
            className="secondary"
            aria-label="加快 0.05 倍"
            disabled={rate >= maxRate}
            onClick={() => onRate(Math.round((rate + rateStep) * 100) / 100)}
          >
            <Plus size={18} />
          </button>
        </div>
      </div>
      <div className="recording-caption">
        <div className="recording-caption-heading">
          <span>逐句字幕</span>
          {!following && <button className="transcript-follow" onClick={resumeFollowing}>回到目前播放</button>}
          <time>{formatTime(time)}</time>
        </div>
        <TranscriptLines
          cues={track.cues}
          activeIndex={activeIndex}
          following={following}
          onBrowse={browseTranscript}
          onSeek={seek}
          ready={ready}
        />
      </div>
      <div className="recording-transport" aria-label="播放控制">
        <button className="secondary" disabled={!ready || sentences.previous === null} onClick={() => jumpToSentence('previous')}>
          <SkipBack size={21} /> 上一句
        </button>
        <button className="secondary" disabled={!ready} onClick={() => skip(-15)} aria-label="倒退 15 秒">
          <RotateCcw size={21} /> 前 15 秒
        </button>
        <button className="primary" onClick={togglePlayback} aria-label={playing ? '暫停' : '播放'}>
          {playing ? <Pause size={23} fill="currentColor" /> : <Play size={23} fill="currentColor" />}
          {playing ? '暫停' : '播放'}
        </button>
        <button className="secondary" disabled={!ready} onClick={() => skip(15)} aria-label="快轉 15 秒">
          <RotateCw size={21} /> 後 15 秒
        </button>
        <button className="secondary" disabled={!ready || sentences.next === null} onClick={() => jumpToSentence('next')}>
          <SkipForward size={21} /> 下一句
        </button>
      </div>
    </section>
  )
}

export default function Listening({ onBack }) {
  const [session, setSession] = useState(loadListening)
  const sessionRef = useRef(session)
  const [request, setRequest] = useState(() => ({
    id: session.activeId,
    at: session.positions[session.activeId] || 0,
  }))
  const [storageError, setStorageError] = useState(false)
  const [query, setQuery] = useState('')
  const index = recordings.findIndex((track) => track.id === request.id)
  const track = recordings[index]
  const results = useMemo(() => searchRecordings(recordings, query), [query])

  const persist = useCallback((next) => {
    sessionRef.current = next
    setSession(next)
    try {
      save(storageKey, next)
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [])

  const recordPosition = useCallback((id, time) => {
    if (!Number.isFinite(time)) return
    const current = sessionRef.current
    const position = Math.round(time * 10) / 10
    if ((current.positions[id] || 0) === position) return
    persist({ ...current, positions: { ...current.positions, [id]: position } })
  }, [persist])

  function selectRecording(selected, at) {
    if (!selected) return
    const current = sessionRef.current
    const position = at ?? current.positions[selected.id] ?? 0
    if (at === undefined && selected.id === request.id) return
    persist({
      ...current,
      activeId: selected.id,
      positions: { ...current.positions, [selected.id]: position },
    })
    setRequest({ id: selected.id, at: position })
    if (window.matchMedia('(max-width: 720px)').matches) window.scrollTo(0, 0)
  }

  return (
    <section className="listening-page">
      <div className="listening-heading">
        <div>
          <button className="listening-back" onClick={onBack}><ArrowLeft size={16} /> 單字卡</button>
          <h1>第五級單字錄音</h1>
          <p>{recordings.length} 段錄音 · {Math.floor(totalMinutes / 60)} 小時 {totalMinutes % 60} 分鐘</p>
        </div>
        <span className="listening-storage" role="status"><HardDrive size={15} /> {storageError ? '儲存失敗' : '本機記錄進度'}</span>
      </div>
      <div className="listening-layout">
        <RecordingPlayer
          key={track.id}
          track={track}
          request={request}
          rate={session.rate}
          onRate={(rate) => persist({ ...sessionRef.current, rate })}
          onPosition={recordPosition}
        />
        <section className="listening-panel recording-library" aria-label="錄音目錄與搜尋">
          <div className="recording-library-header">
            <h2>錄音目錄</h2>
            <label className="search-box">
              <Search size={18} />
              <input type="search" aria-label="搜尋英文單字或編號" placeholder="搜尋英文單字或編號…" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>
          {query.trim() ? (
            <>
              <p className="recording-list-note">搜尋結果 {results.length} 筆{results.length > 60 ? '（顯示前 60 筆）' : ''} · 選取後定位至錄音</p>
              <div className="recording-list">
                {results.slice(0, 60).map(({ track, time, text, type }) => (
                  <button className="recording-result" key={`${track.id}:${time}:${type}`} onClick={() => selectRecording(track, time)}>
                    <span className="recording-result-meta">#{recordingRange(track)} <time>{type === 'range' ? '區間起點' : formatTime(time)}</time></span>
                    <span>{text}</span>
                    {type === 'range' && <small>尚未辨識此單字的精確時間</small>}
                  </button>
                ))}
                {!results.length && <p className="recording-empty">找不到符合的轉錄文字或編號，試試其他拼法。</p>}
              </div>
            </>
          ) : (
            <>
              <p className="recording-list-note">依單字編號倒數排列，未命名的錄音區間為推估。</p>
              <div className="recording-list">
                {recordings.map((recording) => {
                  const position = session.positions[recording.id] || 0
                  return (
                    <button
                      className="recording-row"
                      key={recording.id}
                      aria-current={recording.id === track.id ? 'true' : undefined}
                      onClick={() => selectRecording(recording)}
                    >
                      <span className="recording-row-icon"><Play size={16} fill="currentColor" /></span>
                      <span className="recording-row-main">
                        <strong>#{recordingRange(recording)} {recording.inferred && <small>推估</small>}</strong>
                        {position > 0 && <progress aria-label="已聽進度" value={position} max={recording.duration} />}
                      </span>
                      <span className="recording-row-time">
                        <time>{formatTime(recording.duration)}</time>
                        {position > 0 && <small>{position >= recording.duration - 0.5 ? '已聽完' : `聽到 ${formatTime(position)}`}</small>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
          <p className="recording-list-note recording-list-footer">自動轉錄可能有錯字，搜尋位置以音檔內容為準。</p>
        </section>
      </div>
    </section>
  )
}
