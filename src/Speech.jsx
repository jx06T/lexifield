import { useCallback, useEffect, useRef, useState } from 'react'
import { Volume2, Square } from 'lucide-react'
import { prepareSpeechText } from './speechText.js'
import { startSpeechWarmup } from './speechWarmup.js'

export function useSpeech(settings, notify) {
  const synth = window.speechSynthesis
  const [voices, setVoices] = useState([])
  const [playing, setPlaying] = useState('')
  const playback = useRef(null)
  const speechUnlocked = useRef(false)
  const releasePlayback = useCallback(() => {
    const previous = playback.current
    playback.current = null
    previous?.stopWarmup?.()
  }, [])
  function stop() {
    releasePlayback()
    synth?.cancel()
    setPlaying('')
  }
  useEffect(() => {
    if (!synth) return
    function update() {
      setVoices(synth.getVoices())
    }
    update()
    synth.addEventListener('voiceschanged', update)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      releasePlayback()
      synth.cancel()
    }
  }, [synth, releasePlayback])
  function speak(text) {
    const wasPlaying = playback.current?.text === text
    stop()
    if (wasPlaying) return
    if (!synth || !window.SpeechSynthesisUtterance) {
      notify('此瀏覽器未提供語音合成，可改用支援朗讀的瀏覽器。')
      return
    }
    const u = new SpeechSynthesisUtterance(prepareSpeechText(text))
    u.lang = settings.lang
    u.rate = Number(settings.rate)
    const available = synth.getVoices()
    const voice =
      available.find((v) => v.voiceURI === settings.voice) ||
      available.find(
        (v) => v.lang.toLowerCase() === settings.lang.toLowerCase(),
      )
    if (voice) u.voice = voice
    const request = { text, stopWarmup: null }
    function finish() {
      releasePlayback()
      setPlaying('')
    }
    u.onend = () => {
      if (playback.current === request) finish()
    }
    u.onerror = (e) => {
      if (playback.current !== request) return
      finish()
      if (!['canceled', 'interrupted'].includes(e.error))
        notify('朗讀無法播放，請在設定切換語音，或確認裝置已安裝英文語音。')
    }
    function speakNow() {
      if (playback.current !== request) return
      speechUnlocked.current = true
      synth.speak(u)
    }
    playback.current = request
    setPlaying(text)

    if (settings.warmupSeconds > 0) {
      request.stopWarmup = startSpeechWarmup(settings.warmupSeconds, speakNow)
      if (request.stopWarmup) {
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
    }
    speakNow()
  }
  return {
    voices,
    speak,
    stop,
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
