import { useEffect, useRef, useState } from 'react'
import { Volume2, Square } from 'lucide-react'

export function useSpeech(settings, notify) {
  const synth = window.speechSynthesis
  const [voices, setVoices] = useState([])
  const [playing, setPlaying] = useState('')
  const utterance = useRef(null)
  function stop() {
    utterance.current = null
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
      synth.cancel()
    }
  }, [synth])
  function speak(text) {
    const wasPlaying = playing === text
    stop()
    if (wasPlaying) return
    if (!synth || !window.SpeechSynthesisUtterance) {
      notify('此瀏覽器未提供語音合成，可改用支援朗讀的瀏覽器。')
      return
    }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = settings.lang
    u.rate = Number(settings.rate)
    const available = synth.getVoices()
    const voice =
      available.find((v) => v.voiceURI === settings.voice) ||
      available.find(
        (v) => v.lang.toLowerCase() === settings.lang.toLowerCase(),
      )
    if (voice) u.voice = voice
    u.onend = () => {
      if (utterance.current === u) setPlaying('')
    }
    u.onerror = (e) => {
      if (utterance.current !== u) return
      setPlaying('')
      if (!['canceled', 'interrupted'].includes(e.error))
        notify('朗讀無法播放，請在設定切換語音，或確認裝置已安裝英文語音。')
    }
    utterance.current = u
    setPlaying(text)
    synth.speak(u)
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
