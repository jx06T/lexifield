export const scopes = {
  all: '全部單字',
  recognition: '辨識級',
  production: '輸出級',
  spelling: '需要拼字',
  important: '重點字',
}

export function hasGoals(deck) {
  return deck.mode === 'gsat5' || !!deck.batch || !!deck.scanCount || deck.words.some(
    (w) => w.goal || w.spelling != null || w.marks || w.markNote || w.chunks ||
      w.blocks.some((b) => b.chunks),
  )
}

export function matchesGoal(word, scope) {
  if (scope === 'important')
    return [...word.labels, ...(word.marks ?? [])].some((s) =>
      /[★☆]|星號|重點字|重要單字/.test(s),
    )
  if (scope === 'spelling') return word.spelling === true
  return scope === 'all' || (word.goal ?? 'recognition') === scope
}

export function wordChunks(word) {
  const chunks = [...(word.chunks ?? [])]
  for (const block of word.blocks) {
    if (block.kind !== 'example') continue
    let pairs = block.chunks ?? []
    const marked = [...block.zh.matchAll(/【([^】]+)】/g)]
    if (!pairs.length && block.highlights.length === 1 && marked.length === 1)
      pairs = [{ en: block.highlights[0], zh: marked[0][1] }]
    for (const chunk of pairs) {
      if (!chunks.some((c) => c.en === chunk.en && c.zh === chunk.zh)) chunks.push(chunk)
    }
  }
  return chunks
}

export const abilities = {
  recognition: '辨識',
  production: '輸出',
  spelling: '拼字',
  chunk: '語塊填空',
}

export function skillQuizKey(id, skill) {
  return 'skillQuiz.' + id + '.' + skill
}

export function questionsFor(deck, skill) {
  const questions = []
  deck.words.forEach((word, index) => {
    if (skill === 'spelling' && !word.spelling) return
    if (['production', 'chunk'].includes(skill) && word.goal !== 'production') return
    const example = word.blocks.find((b) => b.kind === 'example')
    if (skill === 'chunk') {
      for (const chunk of wordChunks(word)) {
        const sentence = word.blocks.find(
          (b) => b.kind === 'example' && b.en.includes(chunk.en) &&
            b.zh.replace(/[【】]/g, '').includes(chunk.zh),
        )
        questions.push({
          index, zh: chunk.zh, en: chunk.en,
          context: sentence?.en.replaceAll(chunk.en, '＿＿＿'),
        })
      }
    } else if (word.meaning) {
      questions.push({
        index,
        zh: word.meaning.replace(/[【】]/g, ''),
        en: word.word,
        context: skill === 'recognition' ? example?.en : undefined,
      })
    }
  })
  return questions
}

export function countedPasses(questions, history) {
  const passed = new Set()
  questions.forEach((question, i) => {
    if (history[i]?.lastCorrect) passed.add(question.index)
  })
  return passed.size
}

export function planSpeech(words, selected) {
  const lines = []
  for (const word of words) {
    const seen = new Set()
    function add(text, lang = 'en') {
      if (!text) return
      const clean = text.replace(/[【】]/g, '').trim()
      if (!clean || seen.has(clean)) return
      seen.add(clean)
      lines.push({ text: clean, lang, word: word.word })
    }
    if (selected.includes('word')) add(word.word)
    if (selected.includes('meaning')) add(word.meaning, 'zh-TW')
    for (const block of word.blocks) {
      if (block.kind !== 'example') continue
      if (selected.includes('en')) add(block.en)
      if (selected.includes('zh')) add(block.zh, 'zh-TW')
    }
    if (selected.includes('chunks')) {
      for (const chunk of wordChunks(word)) add(chunk.en)
      for (const block of word.blocks) {
        for (const phrase of block.highlights ?? []) add(phrase)
      }
    }
  }
  return lines
}
