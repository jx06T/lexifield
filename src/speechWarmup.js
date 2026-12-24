const idleMilliseconds = 8000
export const parallelWarmupSeconds = 0.1
export const cardWarmupSeconds = 0.2

export function usesParallelWarmup({ warmupSeconds, warmupMode }) {
  return (
    warmupSeconds === parallelWarmupSeconds &&
    (warmupMode === undefined || warmupMode === 'parallel')
  )
}

export function createSpeechWarmup() {
  let session
  let wait
  let idle
  let cardContext
  let cardAudioReady = false

  function closeOutput() {
    clearTimeout(idle)
    const previous = session
    session = null
    if (!previous) return
    if (previous.context === cardContext) {
      previous.stopCue?.()
      cardContext.suspend().catch(() => {})
    } else {
      previous.context.close().catch(() => {})
    }
  }

  function holdOutput() {
    clearTimeout(idle)
    idle = setTimeout(closeOutput, idleMilliseconds)
  }

  function end() {
    clearTimeout(wait)
    if (session?.holdAfterSpeech) holdOutput()
    else closeOutput()
  }

  function reset() {
    clearTimeout(wait)
    const reusable = cardContext
    cardContext = null
    cardAudioReady = false
    if (reusable && session?.context !== reusable) reusable.close().catch(() => {})
    closeOutput()
  }

  function prepareCardAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext || document.hidden || session || cardAudioReady) return
    try {
      const context = cardContext ??= new AudioContext()
      context.resume().then(() => {
        if (cardContext !== context) return
        cardAudioReady = true
        if (session?.context !== context) context.suspend().catch(() => {})
      }).catch(() => {})
    } catch {
      // If this gesture cannot enable audio, the next card or speech button can retry.
    }
  }

  function waitForCue(output, onReady) {
    if (!onReady) {
      holdOutput()
      return false
    }
    const remaining = output.readyAt - performance.now()
    if (remaining <= 0) {
      output.holdAfterSpeech = true
      return false
    }
    // Bound speech delay by wall time even when the device stalls the audio clock.
    wait = setTimeout(() => {
      output.holdAfterSpeech = true
      onReady()
    }, remaining)
    return true
  }

  function start(seconds, onReady, forCard = false) {
    const clickedAt = performance.now()
    clearTimeout(wait)
    clearTimeout(idle)
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (
      !AudioContext ||
      !Number.isFinite(seconds) ||
      seconds < 0.1 ||
      seconds > 2 ||
      document.hidden
    ) {
      closeOutput()
      return false
    }

    if (
      session?.holdAfterSpeech &&
      session.context.state === 'running' &&
      session.seconds === seconds &&
      forCard === (session.context === cardContext)
    )
      return waitForCue(session, onReady)

    closeOutput()
    try {
      const context = forCard ? (cardContext ??= new AudioContext()) : new AudioContext()
      const output = {
        context,
        seconds,
        readyAt: (forCard ? performance.now() : clickedAt) + seconds * 1000,
        holdAfterSpeech: forCard,
      }
      session = output
      const tone = context.createOscillator()
      const volume = context.createGain()
      const now = context.currentTime
      const endOfCue = now + seconds
      tone.frequency.value = 220
      volume.gain.setValueAtTime(0, now)
      volume.gain.linearRampToValueAtTime(0.005, now + 0.025)
      volume.gain.linearRampToValueAtTime(
        0.0025,
        now + Math.min(0.11, seconds / 2),
      )
      volume.gain.setValueAtTime(0.0025, endOfCue - 0.025)
      const keepOutputOpen = forCard || onReady
      volume.gain.linearRampToValueAtTime(keepOutputOpen ? 0.0003 : 0, endOfCue)
      tone.connect(volume)
      volume.connect(context.destination)
      tone.start(now)
      output.stopCue = () => {
        tone.stop()
        tone.disconnect()
        volume.disconnect()
      }
      context.resume().then(() => {
        if (forCard && cardContext === context) cardAudioReady = true
      }).catch(() => {
        if (session === output) closeOutput()
      })
      if (!keepOutputOpen) {
        tone.stop(endOfCue)
        return false
      }
      return waitForCue(output, onReady)
    } catch {
      reset()
      return false
    }
  }

  return { start, end, reset, closeOutput, prepareCardAudio }
}
