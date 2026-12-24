import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, Square } from 'lucide-react'
import { prepareSpeechText } from './speechText.js'
import { cardWarmupSeconds, createSpeechWarmup, usesParallelWarmup } from './speechWarmup.js'

export function useSpeech(settings, notify) {
  const synth = window.speechSynthesis
  const [voices, setVoices] = useState([])
  const [playing, setPlaying] = useState('')
  const [sequence, setSequence] = useState(null)
  const playback = useRef(null)
  const warmup = useRef(null)
  const speechUnlocked = useRef(false)
  const warmOnCardChange = settings.warmupMode === 'card'
  const releasePlayback = useCallback(() => {
    const previous = playback.current
    playback.current = null
    if (previous) warmup.current?.end()
  }, [])
  function stop() {
    const wasPlaying = Boolean(playback.current)
    releasePlayback()
    if (wasPlaying) synth?.cancel()
    setPlaying('')
    setSequence(null)
  }
  useEffect(() => {
    if (!synth) return
    function update() {
      setVoices(synth.getVoices())
    }
    function releaseHiddenOutput() {
      if (document.hidden) warmup.current?.closeOutput()
    }
    update()
    synth.addEventListener('voiceschanged', update)
    document.addEventListener('visibilitychange', releaseHiddenOutput)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      document.removeEventListener('visibilitychange', releaseHiddenOutput)
      releasePlayback()
      warmup.current?.reset()
      synth.cancel()
    }
  }, [synth, releasePlayback])
  useEffect(() => {
    function prepareOnClick(event) {
      if (!event.isTrusted) return
      warmup.current ??= createSpeechWarmup()
      warmup.current.prepareCardAudio()
    }
    if (warmOnCardChange && synth) document.addEventListener('click', prepareOnClick)
    return () => {
      document.removeEventListener('click', prepareOnClick)
      warmup.current?.reset()
    }
  }, [settings.warmupMode, settings.warmupSeconds, synth, warmOnCardChange])
  function warmCard() {
    if (!warmOnCardChange || !synth || !window.SpeechSynthesisUtterance) return
    warmup.current ??= createSpeechWarmup()
    warmup.current.start(cardWarmupSeconds, undefined, true)
  }
  function speak(text, lines = null, index = 0) {
    const wasPlaying = playback.current?.text === text
    stop()
    if (wasPlaying && !lines) return
    if (!synth || !window.SpeechSynthesisUtterance) {
      notify('此瀏覽器未提供語音合成，可改用支援朗讀的瀏覽器。')
      return
    }
    const u = new SpeechSynthesisUtterance(prepareSpeechText(text))
    const chinese = lines?.[index].lang === 'zh-TW'
    u.lang = chinese ? 'zh-TW' : settings.lang
    u.rate = Number(settings.rate)
    const available = synth.getVoices()
    const voice =
      (!chinese && available.find((v) => v.voiceURI === settings.voice)) ||
      available.find(
        (v) => v.lang.toLowerCase() === u.lang.toLowerCase(),
      ) || (chinese && available.find((v) => /^zh-(Hant|HK)/i.test(v.lang)))
    if (voice) u.voice = voice
    const request = { text }
    function finish() {
      releasePlayback()
      setPlaying('')
      setSequence(null)
    }
    u.onend = () => {
      if (playback.current !== request) return
      finish()
      if (lines?.[index + 1]) speak(lines[index + 1].text, lines, index + 1)
    }
    u.onerror = (e) => {
      if (playback.current !== request) return
      finish()
      if (!['canceled', 'interrupted'].includes(e.error))
        notify(chinese ? '中文朗讀無法播放，請確認裝置已安裝中文語音。' :
          '朗讀無法播放，請在設定切換語音，或確認裝置已安裝英文語音。')
    }
    function speakNow() {
      if (playback.current !== request) return
      speechUnlocked.current = true
      synth.speak(u)
    }
    playback.current = request
    setPlaying(text)
    if (lines) setSequence({ line: lines[index], position: index + 1, total: lines.length })
    if (index > 0) {
      speakNow()
      return
    }

    warmup.current ??= createSpeechWarmup()
    if (usesParallelWarmup(settings)) {
      // Opening the audio device can block, so submit the real speech first.
      speakNow()
      if (playback.current === request) warmup.current.start(settings.warmupSeconds)
      return
    }
    const warmupSeconds = warmOnCardChange ? cardWarmupSeconds : settings.warmupSeconds
    if (warmup.current.start(warmupSeconds, speakNow, warmOnCardChange)) {
      if (!speechUnlocked.current) {
        // iOS needs the first speech call inside the tap handler.
        const unlock = new SpeechSynthesisUtterance('')
        unlock.volume = 0
        synth.speak(unlock)
        synth.cancel()
        speechUnlocked.current = true
      }
      return
    }
    speakNow()
  }
  return {
    voices,
    speak,
    sequence,
    playSequence(lines) {
      if (lines.length) speak(lines[0].text, lines)
    },
    stop,
    warmCard,
    playing,
    supported: Boolean(synth && window.SpeechSynthesisUtterance),
  }
}
export function Listen({ text, audio, large = false }) {
  const active = audio.playing === text
  const label = active ? '停止朗讀' : '朗讀 ' + text
  return (
    <button
      className={'listen ' + (large ? 'large' : '')}
      title={label}
      aria-label={label}
      onClick={() => audio.speak(text)}
    >
      {active ? <Square size={16} /> : <Volume2 size={large ? 21 : 17} />}
    </button>
  )
}
