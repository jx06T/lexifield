export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0))
  const minutes = Math.floor(total / 60)
  return `${minutes}:${String(total % 60).padStart(2, '0')}`
}

export function recordingRange(track) {
  return `${track.high}–${track.low}`
}

export function formatTranscriptSpacing(text) {
  return text
    .replace(/(\p{Script=Han})(?=[\p{Script=Latin}\p{Decimal_Number}])/gu, '$1 ')
    .replace(/([\p{Script=Latin}\p{Decimal_Number}])(?=\p{Script=Han})/gu, '$1 ')
}

export function cueIndexAt(cues, time) {
  let left = 0
  let right = cues.length - 1
  while (left <= right) {
    const middle = Math.floor((left + right) / 2)
    if (cues[middle][0] <= time) left = middle + 1
    else right = middle - 1
  }
  return right
}

export function cueAt(cues, time) {
  const cue = cues[cueIndexAt(cues, time)]
  return cue && time < cue[1] ? formatTranscriptSpacing(cue[2]) : ''
}

export function adjacentCueTimes(cues, time) {
  // Some media engines round the requested seek position down by a few milliseconds.
  const index = cueIndexAt(cues, time + 0.01)
  const inCue = index >= 0 && time < cues[index][1]
  return {
    previous: cues[inCue ? index - 1 : index]?.[0] ?? null,
    next: cues[index + 1]?.[0] ?? null,
  }
}

function matchesWord(text, pattern) {
  const spelledOut = text.replace(/\b[a-z](?:[.\- ]+[a-z]){2,}\b/gi, (letters) =>
    letters.replace(/[.\- ]/g, ''),
  )
  return pattern.test(text) || pattern.test(spelledOut)
}

export function searchRecordings(tracks, query) {
  const term = formatTranscriptSpacing(query.trim())
  if (!term) return []

  const number = /^#?\s*(\d+)$/.exec(term)
  if (number) {
    const value = Number(number[1])
    const exact = tracks.flatMap((track) =>
      track.anchors
        .filter(([n]) => n === value)
        .map(([, time]) => ({ track, time, text: cueAt(track.cues, time), type: 'number' })),
    )
    if (exact.length) return exact
    return tracks
      .filter((track) => value <= track.high && value >= track.low)
      .map((track) => ({ track, time: 0, text: '此編號的錄音區間', type: 'range' }))
  }

  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = /[a-z]/i.test(term)
    ? new RegExp(`(?:^|[^a-z])${escaped}(?![a-z])`, 'i')
    : new RegExp(escaped, 'i')
  const results = []
  for (const track of tracks) {
    let lastMatch = -Infinity
    for (const [time, , text] of track.cues) {
      // Repeated readings of the same word a few seconds apart share one result.
      if (time - lastMatch < 6) continue
      const formatted = formatTranscriptSpacing(text)
      if (!matchesWord(formatted, pattern)) continue
      results.push({ track, time, text: formatted, type: 'word' })
      lastMatch = time
    }
  }
  return results
}
