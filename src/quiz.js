export function restoreQuiz(saved, questionCount) {
  const validQuestion = (index) =>
    Number.isInteger(index) && index >= 0 && index < questionCount
  const history = {}
  for (const [index, record] of Object.entries(saved?.history ?? {})) {
    if (
      String(Number(index)) === index &&
      validQuestion(Number(index)) &&
      Number.isSafeInteger(record?.correct) && record.correct >= 0 &&
      Number.isSafeInteger(record?.wrong) && record.wrong >= 0 &&
      typeof record.lastCorrect === 'boolean' &&
      (record.lastCorrect ? record.correct : record.wrong) > 0
    ) history[index] = record
  }
  const empty = {
    round: null,
    roundId: null,
    results: [],
    paused: false,
    seen: false,
    draft: '',
    history,
  }
  if (
    !Array.isArray(saved?.round) ||
    !saved.round.length ||
    !saved.round.every(validQuestion) ||
    !Array.isArray(saved.results) ||
    saved.results.length > saved.round.length ||
    saved.results.some((value) => typeof value !== 'boolean')
  ) return empty

  if (saved.history == null) {
    saved.results.forEach((correct, position) => {
      countAnswer(history, saved.round[position], correct)
    })
  }
  return {
    ...empty,
    round: saved.round,
    roundId: typeof saved.roundId === 'string' ? saved.roundId : null,
    results: saved.results,
    paused: saved.paused === true,
    seen: saved.seen === true,
    draft: typeof saved.draft === 'string' ? saved.draft : '',
  }
}

function countAnswer(history, index, correct) {
  const previous = history[index] || { correct: 0, wrong: 0 }
  history[index] = {
    correct: previous.correct + (correct ? 1 : 0),
    wrong: previous.wrong + (correct ? 0 : 1),
    lastCorrect: correct,
  }
}

export function recordQuizAnswer(session, correct) {
  const index = session.round?.[session.results.length]
  if (index === undefined || !session.seen) return session
  const history = { ...session.history }
  countAnswer(history, index, correct)
  return {
    ...session,
    history,
    results: [...session.results, correct],
    seen: false,
    draft: '',
  }
}
