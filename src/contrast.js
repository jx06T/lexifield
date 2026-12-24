import { matchesGoal } from './goals.js'

export const types = {
  basic: '中英詞義辨識',
  form: '相似字形',
  similar: '相近語意',
  sense: '多義字情境',
  collocation: '搭配與介系詞',
  derivation: '詞類變化',
  cloze: '陌生例句填空',
  gsat: '學測風格詞彙',
}

export const relations = {
  form: '字形相近',
  similar: '語意相近',
  sound: '發音相近',
  derivation: '詞類變化',
  collocation: '搭配差異',
  confused: '實際誤選',
  other: '其他比較',
}

export const blankPractice = { cards: {}, edits: {}, attempts: [], round: null }

export function cleanKey(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[\s\p{P}]+/gu, ' ').trim()
}

function required(value, name) {
  if (typeof value !== 'string' || !cleanKey(value)) throw Error(name + ' 需要有效文字。')
  return value.trim()
}

function normalizeList(value, name, normalize) {
  if (value == null) return []
  if (!Array.isArray(value)) throw Error(name + ' 必須是陣列。')
  return value.map((item, i) => normalize(item, name + ' 第 ' + (i + 1) + ' 筆'))
}

function relation(item, label) {
  if (!Object.hasOwn(relations, item?.type)) throw Error(label + ' 的關聯類型 type 無效。')
  const word = required(item.word, label + ' 的 word')
  const meaning = required(item.meaning, label + ' 的 meaning')
  const reason = item.reason == null ? '' : required(item.reason, label + ' 的 reason')
  if (item.verified === true && !reason) throw Error(label + ' 需填寫排除理由 reason。')
  if (item.verified != null && typeof item.verified !== 'boolean')
    throw Error(label + ' 的 verified 必須是布林值。')
  return {
    word, type: item.type, meaning,
    ...(item.pos && { pos: required(item.pos, label + ' 的 pos') }),
    ...(reason && { reason }),
    ...(item.verified === true && { verified: true }),
  }
}

function question(item, label) {
  if (!Object.hasOwn(types, item?.type)) throw Error(label + ' 的題型 type 無效。')
  if (item.verified !== true) throw Error(label + ' 需要逐項審題後標註 verified: true。')
  const answer = required(item.answer, label + ' 的 answer')
  const meaning = required(item.meaning, label + ' 的情境詞義 meaning')
  const options = normalizeList(item.options, label + ' 的 options', (o, name) => ({
    text: required(o?.text, name + ' 的 text'),
    reason: required(o?.reason, name + ' 的 reason'),
    ...(o?.word && { word: required(o.word, name + ' 的 word') }),
  }))
  if (options.length !== 4 || new Set(options.map((o) => cleanKey(o.text))).size !== 4)
    throw Error(label + ' 必須有四個不同的選項，請檢查大小寫、空格及標點。')
  if (!options.some((o) => o.text === answer))
    throw Error(label + ' 的 answer 必須和其中一個選項的 text 完全相同。')
  if (new Set(options.map((o) => cleanKey(o.reason))).size !== 4)
    throw Error(label + ' 請為每個選項提供各自的解析，不可重複套用。')
  const usage = item.usage == null ? '' : required(item.usage, label + ' 的 usage')
  const transfer = item.sentence != null
  let prompt
  if (transfer) {
    const sentence = required(item.sentence, label + ' 的 sentence')
    const begin = sentence.indexOf(answer)
    const partOfWord = /[\p{L}\p{N}]/u
    if (item.prompt != null || sentence.split(answer).length !== 2 ||
      (partOfWord.test(answer[0]) && partOfWord.test(sentence[begin - 1] ?? '')) ||
      (partOfWord.test(answer.at(-1)) && partOfWord.test(sentence[begin + answer.length] ?? '')))
      throw Error(label + ' 的 sentence 必須含答案原文一次，且與 prompt 擇一。')
    prompt = sentence.replace(answer, '____')
  } else {
    prompt = required(item.prompt, label + ' 的 prompt')
  }
  if (['cloze', 'collocation', 'derivation', 'gsat'].includes(item.type) &&
      (prompt.match(/_{3,}/g) ?? []).length !== 1)
    throw Error(label + ' 需要恰好一個 ____ 空格。')
  return {
    type: item.type, prompt, options, answer, meaning, verified: true,
    ...(usage && { usage }),
  }
}

export function normalizeContrast(raw, word, label) {
  const related = normalizeList(raw.related, label + ' 的 related', relation)
  const questions = normalizeList(raw.questions, label + ' 的 questions', question)
  const terms = new Set([cleanKey(word)])
  for (const pair of related) {
    const term = cleanKey(pair.word)
    if (terms.has(term)) throw Error(label + ' 易混字重複或等於目標字「' + pair.word + '」。')
    terms.add(term)
  }
  return {
    ...(related.length > 0 && { related }),
    ...(questions.length > 0 && { questions }),
  }
}

function sentences(words) {
  return new Set(words.flatMap((w) => w.blocks.filter((b) => b.kind === 'example').map((b) => cleanKey(b.en))))
}

function checkQuestion(q, examples, label) {
  const completed = q.prompt.replace(/_{3,}/g, () => q.answer)
  const normalizedPrompt = cleanKey(q.prompt)
  if (examples.has(cleanKey(completed)) || examples.has(normalizedPrompt))
    throw Error(label + ' 與字卡例句重複，請提供新情境。')
  for (const example of examples) {
    if (example.length > 20 && normalizedPrompt.includes(example))
      throw Error(label + ' 題幹使用了原有字卡例句，請換一個新情境。')
  }
}

export function pauseRound(round, now = Date.now()) {
  if (!round || round.paused || round.results.length === round.items.length) return round
  const elapsed = round.pending ? 0 : round.elapsed + Math.max(0, now - round.startedAt)
  return { ...round, paused: true, elapsed }
}

export function validateBank(words) {
  if (!words.some((w) => w.questions)) return
  const examples = sentences(words)
  const seen = new Set()
  for (const word of words) {
    for (const q of word.questions ?? []) {
      checkQuestion(q, examples, word.word)
      const key = cleanKey(q.prompt)
      if (seen.has(key)) throw Error(word.word + ' 有重複題幹，請只保留一題。')
      seen.add(key)
    }
  }
}

export function cardKey(id, index) {
  return JSON.stringify([id, index])
}

export function bankCard(store, id, index, word) {
  return store.cards[cardKey(id, index)] ?? word
}

// A batch references the existing deck by number and headword. Never match by spelling alone.
export function importBank(input, deck, id, store) {
  const raw = input.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\x60{3}$/, '')
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    throw Error('題庫 JSON 語法有誤，請檢查引號及逗號。')
  }
  if (data?.mode !== 'contrast' || !Array.isArray(data.words) || !data.words.length)
    throw Error('追加題庫需要 mode 為 contrast，並提供非空的 words 陣列。')
  if (data.level != null && data.level !== deck.level) throw Error('題庫 Level 與目前字集不符。')
  if (data.batch && data.batch !== deck.batch) throw Error('批次名稱與目前字集不符。')
  if (data.deckId != null && data.deckId !== id) throw Error('題庫屬於其他字集，請先切換字集。')
  const cards = { ...store.cards }
  const examples = sentences(deck.words)
  const existing = new Map()
  deck.words.forEach((word, index) => {
    for (const q of bankCard(store, id, index, word).questions ?? [])
      existing.set(cleanKey(q.prompt), { index, q })
  })
  let added = 0
  let links = 0
  let skipped = 0
  for (const item of data.words) {
    const word = required(item?.word, '題庫目標 word')
    const matches = deck.words.flatMap((w, index) =>
      String(item.number) === w.number && cleanKey(w.word) === cleanKey(word) ? [index] : [],
    )
    const label = String(item.number) + '. ' + word
    if (matches.length !== 1) throw Error(label + ' 無法唯一對應目前字集，請核對編號與拼字。')
    const index = matches[0]
    const key = cardKey(id, index)
    const target = deck.words[index]
    const current = cards[key] ?? target
    const incoming = normalizeContrast(item, word, label)
    if (!incoming.related && !incoming.questions) throw Error(label + ' 缺少可追加的 related 或 questions。')
    const related = [...(current.related ?? [])]
    const questions = [...(current.questions ?? [])]
    for (const pair of incoming.related ?? []) {
      const old = related.find((r) => cleanKey(r.word) === cleanKey(pair.word))
      if (old) {
        if (JSON.stringify(old) !== JSON.stringify(pair))
          throw Error(label + ' 與既有關聯「' + pair.word + '」內容衝突，請先在卡片編輯。')
        skipped++
      } else {
        related.push(pair)
        links++
      }
    }
    for (const q of incoming.questions ?? []) {
      checkQuestion(q, examples, label)
      const signature = cleanKey(q.prompt)
      const prior = existing.get(signature)
      if (prior) {
        if (prior.index !== index || JSON.stringify(prior.q) !== JSON.stringify(q))
          throw Error(label + ' 的題幹已存在且內容不同，請在題庫修改原題。')
        skipped++
      } else {
        existing.set(signature, { index, q })
        questions.push(q)
        added++
      }
    }
    cards[key] = { related, questions }
  }
  if (!added && !links && !skipped) throw Error('找不到可追加的 related 或 questions。')
  return { cards, added, links, skipped }
}

export function withoutDeck(store, id) {
  const cards = Object.fromEntries(Object.entries(store.cards).filter(([key]) => JSON.parse(key)[0] !== id))
  const edits = Object.fromEntries(Object.entries(store.edits).filter(([, edit]) => edit.deckId !== id))
  const attempts = store.attempts.filter((a) => a.deckId !== id)
  const round = filterRound(store.round, (item) => item.deckId !== id)
  return { cards, edits, attempts, round }
}

function relatedQuestion(word, related, confused) {
  if (!word.meaning) return null
  const meaning = word.meaning.replace(/[【】]/g, '')
  const used = new Set([cleanKey(meaning)])
  const target = meaning.split(/[、，,；;／/]/).map(cleanKey)
  const priority = (r) => (confused.get(cleanKey(r.word)) ?? 0) * 10 +
    (r.pos && word.pos && r.pos === word.pos ? 2 : 0) + (r.type === 'other' ? 0 : 1)
  const candidates = related.filter((r) => r.verified && r.reason)
    .sort((a, b) => priority(b) - priority(a))
  const options = [{ text: word.word, reason: word.word + ' 的核心詞義是「' + meaning + '」。' }]
  for (const pair of candidates) {
    const senses = pair.meaning.split(/[、，,；;／/]/).map(cleanKey)
    if (senses.some((s) => !s || used.has(s) || target.includes(s))) continue
    options.push({ text: pair.word, reason: pair.meaning + '。' + pair.reason })
    senses.forEach((s) => used.add(s))
    if (options.length === 4) break
  }
  if (options.length !== 4) return null
  return {
    type: 'basic', prompt: '哪個英文單字符合「' + meaning + '」？',
    options, answer: word.word, meaning, generated: true,
  }
}

export function practiceHistory(attempts) {
  const records = new Map()
  const pairs = new Map()
  const skills = new Map()
  const variants = new Map()
  const recent = new Map()
  for (const a of attempts) {
    if (a.invalid) continue
    const term = cardKey(a.deckId, a.index)
    const record = records.get(a.key) ?? { times: 0, misses: 0 }
    record.times++
    if (!a.correct) {
      record.misses++
      const group = pairs.get(term) ?? new Map()
      const other = cleanKey(a.distractor)
      group.set(other, (group.get(other) ?? 0) + 1)
      pairs.set(term, group)
    }
    record.last = a
    records.set(a.key, record)
    recent.set(term, a.at)
    const ability = term + a.type
    const summary = skills.get(ability) ?? { type: a.type, count: 0, correct: 0, last: null }
    summary.count++
    if (a.correct) summary.correct++
    summary.last = a
    skills.set(ability, summary)
    variants.set(ability, a.key)
  }
  return { records, pairs, skills, variants, recent }
}

export function buildBank(decks, store, history) {
  const questions = []
  for (const { id, data } of decks) {
    data.words.forEach((word, index) => {
      const term = cardKey(id, index)
      const card = bankCard(store, id, index, word)
      const questionsForWord = [...(card.questions ?? [])]
      const generated = relatedQuestion(word, card.related ?? [], history.pairs.get(term) ?? new Map())
      if (generated && !questionsForWord.some((q) => cleanKey(q.prompt) === cleanKey(generated.prompt)))
        questionsForWord.push(generated)
      for (const item of questionsForWord) {
        const key = JSON.stringify([id, index, item.type, cleanKey(item.prompt)])
        const edit = store.edits[key]
        const q = edit?.question ?? item
        questions.push({
          ...q, key, term, index, deckId: id, level: data.level, word,
          hasLinks: !!card.related?.length,
          batch: data.batch || data.title, disabled: !!edit?.disabled, report: edit?.report,
        })
      }
    })
  }
  return questions
}

export function filterBank(bank, filters, history, now = Date.now()) {
  const { deckIds, level, goal, type, scope, mark, recent } = filters
  return bank.filter((q) => {
    if (q.disabled || !deckIds.includes(q.deckId)) return false
    if (level && String(q.level) !== level) return false
    if (type && q.type !== type) return false
    if (goal && !matchesGoal(q.word, goal)) return false
    if (mark && !(q.word.marks ?? []).includes(mark) && !q.word.labels.includes(mark)) return false
    if (scope === 'wrong' && history.records.get(q.key)?.last.correct !== false) return false
    if (scope === 'missed' && !history.records.get(q.key)?.misses) return false
    if (scope === 'confused' && !history.pairs.has(q.term) &&
      !q.hasLinks && !['form', 'similar', 'derivation', 'collocation'].includes(q.type)) return false
    if (scope === 'recent' &&
      now - Math.max(history.recent.get(q.term) ?? 0, recent?.[q.term] ?? 0) > 7 * 86400000)
      return false
    return true
  })
}

export function weightOf(q, history, now, useMarks) {
  const record = history.records.get(q.key)
  const skill = q.term + q.type
  let weight = history.skills.has(skill) ? 1 : 3
  if (!record) weight += 2
  else {
    const last = record.last
    const days = Math.max(0, (now - last.at) / 86400000)
    if (!last.correct) weight += 4 + 5 / (days + 1)
    if (last.confidence === 'low') weight += 3
    if (last.ms > 15000) weight += 2
    weight += Math.min(5, days / 4)
    if (history.variants.get(skill) === q.key) weight *= 0.8
  }
  const pair = history.pairs.get(q.term)
  if (pair) {
    const repeats = q.options.filter((o) => o.text !== q.answer)
      .map((o) => pair.get(cleanKey(o.word || o.text)) ?? 0)
    weight += Math.min(6, Math.max(...repeats) * 2)
  }
  if (useMarks) {
    const marks = q.word.marks ?? []
    if (matchesGoal(q.word, 'important')) weight *= 1.6
    if (marks.includes('圈英文') && ['basic', 'form'].includes(q.type)) weight *= 1.6
    if (marks.includes('圈詞性') && q.type === 'derivation') weight *= 2
    if (marks.includes('圈中文') && ['sense', 'similar'].includes(q.type)) weight *= 2
    if (marks.includes('三角形') && ['cloze', 'collocation', 'gsat'].includes(q.type)) weight *= 2
    if (marks.includes('圈 cold') && q.type === 'sense') weight *= 1.5
    if (q.word.goal === 'production' && ['cloze', 'collocation', 'gsat'].includes(q.type)) weight *= 1.5
    if (q.word.spelling && q.type === 'form') weight *= 1.5
  }
  return weight
}

function shuffled(options) {
  const copy = [...options]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = copy[i]
    copy[i] = copy[j]
    copy[j] = swap
  }
  return copy
}

export function makeRound(pool, count, history, settings, now = Date.now()) {
  const adaptive = settings.order === 'adaptive'
  const ranked = pool.map((q) => {
    const weight = adaptive ? weightOf(q, history, now, settings.weightMarks) : 1
    const previous = history.variants.get(q.term + q.type)
    return { q, rank: -Math.log(1 - Math.random()) / weight, repeated: q.key === previous }
  }).sort((a, b) => a.rank - b.rank)
  const seen = new Set()
  const first = []
  const rest = []
  // Prefer a fresh context for the same word and skill when a variant is available.
  const variants = new Set(ranked.filter((r) => !r.repeated).map(({ q }) => q.term + q.type))
  for (const { q, repeated } of ranked) {
    if (adaptive && repeated && variants.has(q.term + q.type)) {
      rest.push(q)
      continue
    }
    if (adaptive && seen.has(q.term)) rest.push(q)
    else first.push(q)
    seen.add(q.term)
  }
  const items = [...first, ...rest].slice(0, count).map((q) => {
    const options = shuffled(q.options)
    const last = history.records.get(q.key)?.last
    const index = options.findIndex((o) => o.text === q.answer)
    if (index === last?.answerPosition) {
      const swap = (index + 1 + Math.floor(Math.random() * 3)) % 4
      const correct = options[index]
      options[index] = options[swap]
      options[swap] = correct
    }
    const { report, ...item } = q
    return { ...item, options, word: q.word.word }
  })
  return {
    id: globalThis.crypto?.randomUUID?.() || String(now) + Math.random(),
    items, results: [], feedback: settings.feedback, pending: false,
    startedAt: now, elapsed: 0, paused: false, confidence: '',
  }
}

export function gradeChoice(store, choice, now = Date.now()) {
  const round = store.round
  if (!round || round.paused || round.pending) return store
  const q = round.items[round.results.length]
  if (!q || !q.options.some((o) => o.text === choice) || store.edits[q.key]?.disabled) return store
  const selected = q.options.find((o) => o.text === choice)
  const correct = choice === q.answer
  const result = {
    key: q.key, roundId: round.id, deckId: q.deckId, index: q.index, word: q.word,
    prompt: q.prompt, type: q.type, choice, answer: q.answer, correct,
    distractor: correct ? '' : selected.word || choice,
    answerPosition: q.options.findIndex((o) => o.text === q.answer),
    confidence: round.confidence, at: now,
    ms: round.elapsed + Math.max(0, now - round.startedAt),
    options: q.options.map((o) => o.text),
    repeated: store.attempts.some((a) => a.key === q.key),
  }
  return {
    ...store,
    attempts: [...store.attempts, result],
    round: {
      ...round, results: [...round.results, result], confidence: '',
      elapsed: 0, startedAt: now, pending: round.feedback === 'instant',
    },
  }
}

function filterRound(round, keep) {
  if (!round) return null
  const items = round.items.filter(keep)
  if (items.length === round.items.length) return round
  if (!items.length) return null
  const results = round.results.filter(keep)
  const pending = round.pending && keep(round.results.at(-1))
  const changed = !round.pending && round.results.length < round.items.length &&
    !keep(round.items[round.results.length])
  return {
    ...round, items, results, pending,
    ...(changed && { elapsed: 0, confidence: '', startedAt: Date.now() }),
  }
}

export function withoutInvalidQuestion(round, key) {
  return filterRound(round, (q) => q.key !== key)
}

export function reviseQuestion(store, q, edit) {
  const original = store.edits[q.key]
  const updated = { ...original, deckId: q.deckId, ...edit }
  const invalidate = edit.disabled || edit.question
  return {
    ...store,
    edits: { ...store.edits, [q.key]: updated },
    attempts: invalidate ? store.attempts.map((a) =>
      a.key === q.key ? { ...a, invalid: true } : a,
    ) : store.attempts,
    round: invalidate ? withoutInvalidQuestion(store.round, q.key) : store.round,
  }
}

