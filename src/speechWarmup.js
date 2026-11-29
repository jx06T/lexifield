export function startSpeechWarmup(seconds, onReady) {
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext || !Number.isFinite(seconds) || seconds < 0.1 || seconds > 2)
    return null

  let context
  let stop
  try {
    context = new AudioContext()
    const tone = context.createOscillator()
    const volume = context.createGain()
    const start = context.currentTime
    const end = start + seconds
    tone.frequency.value = 300
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(0.005, start + 0.025)
    volume.gain.linearRampToValueAtTime(0.0025, start + Math.min(0.11, seconds / 2))
    volume.gain.setValueAtTime(0.0025, end - 0.025)
    volume.gain.linearRampToValueAtTime(0, end)
    tone.connect(volume)
    volume.connect(context.destination)
    let pending = true
    let timeout

    function finish() {
      if (!pending) return
      pending = false
      clearTimeout(timeout)
      volume.disconnect()
      onReady()
    }

    // Keep the output open while the speech engine takes over.
    stop = () => {
      pending = false
      clearTimeout(timeout)
      tone.onended = null
      context.close().catch(() => {})
    }

    tone.onended = finish
    tone.start(start)
    tone.stop(end)
    const resumed = context.resume()
    timeout = setTimeout(finish, seconds * 1000 + 500)
    resumed.catch(finish)
    return stop
  } catch {
    if (stop) stop()
    else context?.close().catch(() => {})
    return null
  }
}
