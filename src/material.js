import { normalizeContrast, validateBank } from './contrast.js'

const wordHeading =
  /^(\d+)[.、．)]\s*([A-Za-z][A-Za-z'-]*(?: [A-Za-z][A-Za-z'-]*)*)\s*(.*)$/
const summaryHeading =
  /^(本輪拼字重點|常用但難以聯想的第二語意|中文\s*[→➜]\s*英文語塊總整理|本輪最優先掌握的.+|拼字重點|重點總整理|易混字總整理|語塊總整理)$/
const partOfSpeech =
  /^(?:[（(]((?:n|v|adj|adv|prep|phr|conj|pron)\.)[）)]|((?:n|v|adj|adv|prep|phr|conj|pron)\.)\s*)\s*/i
const exampleUsage =
  /[（(]((?:(?:n|v|adj|adv|prep|phr|conj|pron|interj|det|aux|num)\.)[^()（）]*|片語|諺語)[）)]$/
const missing = (s) =>
  !s ||
  /^[•●*…._\s]+$/.test(s) ||
  /^(?:點擊|點選|按一下|顯示|查看|揭曉)(?:以|查看|揭曉|顯示)?(?:英文|答案|英文答案)$/.test(
    s,
  )
const stripBold = (text) => text.replace(/\*\*/g, '')

function parseWord(match, lines) {
  const [, number, word, tail] = match
  const cleanTail = tail
    .replace(/[☆★⭕].*|【.*?】/g, '')
    .replace(/^[：:]\s*/, '')
    .trim()
  const posMatch = cleanTail.match(partOfSpeech)
  const card = {
    number,
    word: word.trim(),
    pos: posMatch?.[1] || posMatch?.[2] || '',
    meaning: cleanTail.replace(partOfSpeech, ''),
    blocks: [],
    labels: tail.match(/【[^】]+】|☆|⭕[^【]*/g) || [],
  }
  const body = lines.filter(
    (line) => !/^\d+\s*[-–—]\s*\d+(?:[.．]\s*.*)?$/.test(stripBold(line)),
  )
  for (let i = 0; i < body.length; i++) {
    const line = stripBold(body[i])
    const sense = line.match(/^[①②③④⑤⑥⑦⑧⑨⑩]\s*(.+)/)
    const pos = line.match(partOfSpeech)
    if (sense) {
      card.blocks.push({ kind: 'sense', text: sense[1] })
      if (!card.meaning) card.meaning = sense[1]
    } else if (i === 0 && pos && !card.meaning) {
      card.pos ||= pos[1] || pos[2]
      card.meaning = line.replace(partOfSpeech, '').replace(/。$/, '')
    } else if (/^[-•]\s+[A-Za-z"'“‘]/.test(line)) {
      const content = body[i].replace(/^[-•]\s+/, '')
      const split = content.match(/^([^：\t]+)[：\t]\s*(.+)$/)
      if (split)
        card.blocks.push({
          kind: 'example',
          en: split[1],
          zh: stripBold(split[2]),
        })
      else if (!/[\u3400-\u9fff]/.test(content)) {
        const next = stripBold(body[i + 1] || '')
        const hasTranslation =
          /[\u3400-\u9fff]/.test(next) &&
          !/^[-•①②③④⑤]|[:：\t]/.test(next) &&
          !next.includes('：')
        card.blocks.push({
          kind: 'example',
          en: content,
          zh: hasTranslation ? next : '',
        })
        if (hasTranslation) i++
      } else card.blocks.push({ kind: 'note', text: stripBold(content) })
    } else card.blocks.push({ kind: 'note', text: line })
  }
  return card
}

function cells(line) {
  if (line.includes('\t')) return line.split(/\t+/).map((s) => s.trim())
  if (line.includes('|'))
    return line
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((s) => s.trim())
  return []
}

export function parseText(input) {
  const rawLines = input
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((s) => s.trim().replace(/^#{1,6}\s+/, ''))
    .filter((line) => stripBold(line).trim())
  const lines = rawLines.map(stripBold)
  const first = lines.findIndex((s) => wordHeading.test(s))
  if (first < 0)
    throw Error(
      '找不到編號詞條。請使用「496. Haste」這樣的標題，或切換到 JSON 範例。',
    )
  const titleLine = first ? lines[0] : '我的單字教材'
  const titleParts = titleLine.match(/^(.*?)\s*[：:]\s*(\d+\s*[–—-]\s*\d+)$/)
  const deck = {
    title: titleParts?.[1] || titleLine,
    range: titleParts?.[2] || '',
    focus: lines
      .slice(1, first)
      .filter((s) => s.startsWith('- '))
      .map((s) => s.slice(2)),
    words: [],
    sections: [],
    phrases: [],
  }
  const groups = lines
    .map((line) => line.match(/^(\d+)\s*[-–—]\s*(\d+)[.．]\s+(.+)/))
    .filter(Boolean)
  let index = first
  while (index < lines.length && wordHeading.test(lines[index])) {
    const start = index++
    while (
      index < lines.length &&
      !wordHeading.test(lines[index]) &&
      !summaryHeading.test(lines[index])
    )
      index++
    const word = parseWord(
      lines[start].match(wordHeading),
      rawLines.slice(start + 1, index),
    )
    const group = groups.find(
      (g) =>
        Number(word.number) >= Number(g[1]) &&
        Number(word.number) <= Number(g[2]),
    )
    if (group)
      word.labels = [
        ...new Set([
          ...word.labels,
          ...(group[3].match(/【[^】]+】|☆|★/g) || []),
        ]),
      ]
    deck.words.push(word)
  }
  let section,
    phraseMode = false,
    pendingChinese = ''
  for (const line of lines.slice(index)) {
    if (summaryHeading.test(line)) {
      phraseMode = line.includes('語塊')
      pendingChinese = ''
      section = { title: line, rows: [], notes: [] }
      if (!phraseMode) deck.sections.push(section)
      continue
    }
    if (!section || /^(共\s*\d+\s*組|語塊回想測驗|顯示英文)/.test(line))
      continue
    const pair = cells(line)
    if (
      pair.length &&
      (pair.every((s) => /^[-:\s]*$/.test(s)) ||
        /^(單字|中文|正確拼字)$/.test(pair[0]))
    )
      continue
    if (phraseMode) {
      if (pair.length >= 2 && pair[0])
        deck.phrases.push({ zh: pair[0], en: missing(pair[1]) ? '' : pair[1] })
      else if (!pair.length && /[\u3400-\u9fff]/.test(line))
        pendingChinese = line
      else if (!pair.length && pendingChinese) {
        deck.phrases.push({ zh: pendingChinese, en: missing(line) ? '' : line })
        pendingChinese = ''
      }
    } else if (pair.length >= 2)
      section.rows.push([pair[0], pair.slice(1).join('／')])
    else section.notes.push(line)
  }
  return deck
}

function field(value, label) {
  if (value == null) return ''
  if (typeof value !== 'string') throw Error(label + ' 必須是文字。')
  return value.trim()
}
function list(value, label) {
  if (value == null) return []
  if (!Array.isArray(value)) throw Error(label + ' 必須是陣列。')
  return value
}
function required(value, label) {
  const result = field(value, label)
  if (!result) throw Error('缺少' + label + '。')
  return result
}
function normalizeChunks(value, label) {
  return list(value, label).map((pair, i) => ({
    en: required(pair?.en, label + '[' + i + '].en'),
    zh: required(field(pair?.zh, label).replace(/[【】]/g, ''), label + '[' + i + '].zh'),
  }))
}

function normalizeExample(example, label) {
  const source = required(example?.en, '英文例句')
  const marked = Array.from(source.matchAll(/\*\*([^*\n]+)\*\*/g), ([, text]) =>
    text.trim(),
  ).filter(Boolean)
  const en = stripBold(source).trim()
  const explicit = list(example.highlights, '英文語塊 highlights').map((value) =>
    required(value, '英文語塊'),
  )
  const chunks = normalizeChunks(example.chunks, label + ' 例句 chunks')
  const highlights = [...new Set([...marked, ...explicit, ...chunks.map((c) => c.en)])]
  for (const phrase of highlights) {
    if (!en.includes(phrase))
      throw Error(`${label} 英文例句找不到語塊「${phrase}」。請使用例句中的原文。`)
  }
  const translation = field(example.zh, '中文翻譯')
  const usage = translation.match(exampleUsage)
  const zh = usage ? translation.slice(0, usage.index).trimEnd() : translation
  for (const chunk of chunks) {
    if (!chunk.zh || !zh.replace(/[【】]/g, '').includes(chunk.zh))
      throw Error(label + ' 中文翻譯找不到語塊「' + chunk.zh + '」。')
  }
  return {
    kind: 'example',
    en,
    zh,
    pos: field(example.pos, '例句詞性') || usage?.[1].trim() || '',
    highlights,
    ...(chunks.length && { chunks }),
  }
}
function isLevel(value) {
  return Number.isSafeInteger(value) && value > 0
}
function levelFromTitle(title) {
  const match = title.normalize('NFKC').match(/\bLevel\s*(\d+)\b(?!\.\d)/i)
  const level = Number(match?.[1])
  return isLevel(level) ? level : null
}
export function normalizeDeck(data) {
  if (!data || !Array.isArray(data.words) || !data.words.length)
    throw Error('教材必須包含至少一筆 words 詞條。')
  const title = field(data.title, '教材名稱') || '我的單字教材'
  const advanced = data.mode === 'gsat5'
  if (advanced && data.level !== 5) throw Error('學測五級單字需要 level 為 5。')
  const batch = field(data.batch, '批次 batch')
  const scanCount = data.scanCount
  if (scanCount != null && (!isLevel(scanCount) || scanCount < data.words.length))
    throw Error('scanCount 必須是正整數，且不得少於匯入的單字數。')
  const numbers = new Set()
  const words = data.words.map((w, i) => {
    const label = '第 ' + (i + 1) + ' 張卡片'
    const word = required(w?.word, label + '的 word')
    const number = String(w.number ?? i + 1)
    if (advanced) {
      if (
        (w.number != null && !['string', 'number'].includes(typeof w.number)) ||
        !/^\d+$/.test(number) || !isLevel(Number(number)) || numbers.has(Number(number))
      )
        throw Error(label + ' 的原編號 number 必須是本批唯一的正整數。')
      numbers.add(Number(number))
    }
    if (w.goal != null && !['recognition', 'production'].includes(w.goal))
      throw Error(label + ' 的 goal 請填 recognition 或 production。')
    if (w.spelling != null && typeof w.spelling !== 'boolean')
      throw Error(label + ' 的 spelling 必須是 true 或 false。')
    const marks = list(w.marks, label + ' 的 marks').map((s) => required(s, label + ' 的標記'))
    const markNote = field(w.markNote, label + ' 的 markNote')
    const chunks = normalizeChunks(w.chunks, label + ' 的 chunks')
    const blocks = list(w.blocks, 'blocks').map((b) => {
      if (b?.kind === 'example') return normalizeExample(b, label)
      if (!['sense', 'note'].includes(b?.kind))
        throw Error(label + ' 有無法辨識的內容種類。')
      return { kind: b.kind, text: required(b.text, '補充內容') }
    })
    for (const e of list(w.examples, 'examples'))
      blocks.push(normalizeExample(e, label))
    for (const n of list(w.notes, 'notes'))
      blocks.push({ kind: 'note', text: required(n, '補充內容') })
    return {
      number,
      word,
      pos: field(w.pos, '詞性'),
      meaning: advanced ? required(w.meaning, label + '的核心詞義 meaning') : field(w.meaning, '詞義'),
      ipa: field(w.ipa, '音標'),
      labels: list(w.labels, 'labels').map((s) => field(s, '標記')),
      blocks,
      ...(w.goal != null && { goal: w.goal }),
      ...((w.spelling != null || marks.includes('底線')) && { spelling: w.spelling ?? true }),
      ...(marks.length && { marks: [...new Set(marks)] }),
      ...(markNote && { markNote }),
      ...(chunks.length && { chunks }),
      ...normalizeContrast(w, word, label),
    }
  })
  validateBank(words)
  return {
    title,
    ...(advanced && { mode: 'gsat5' }),
    ...(batch && { batch }),
    ...(scanCount != null && { scanCount }),
    level: isLevel(data.level) ? data.level : levelFromTitle(title),
    range: field(data.range, '範圍'),
    focus: list(data.focus, 'focus').map((s) => field(s, '重點')),
    words,
    sections: list(data.sections, 'sections').map((s) => ({
      title: required(s?.title, '整理標題'),
      rows: list(s.rows, 'rows').map((row) => {
        if (!Array.isArray(row) || row.length !== 2)
          throw Error('總整理每列需要兩欄。')
        return row.map((v) => required(v, '表格欄位'))
      }),
      notes: list(s.notes, 'notes').map((v) => field(v, '備註')),
    })),
    phrases: list(data.phrases, 'phrases').map((p) => {
      const en = field(p?.en, '英文答案')
      return { zh: required(p?.zh, '中文題目'), en: missing(en) ? '' : en }
    }),
  }
}
export function parseMaterial(input, mode = 'standard') {
  const raw = input
    .trim()
    .replace(/^```(?:json|text|markdown)?\s*\n?/i, '')
    .replace(/\n?```$/, '')
    .trim()
  if (!raw) throw Error('請先貼上教材。')
  if (/^[{[]/.test(raw)) {
    let data
    try {
      data = JSON.parse(raw)
    } catch {
      throw Error('JSON 語法有誤，請檢查引號、逗號和括號。')
    }
    if (!isLevel(data?.level))
      throw Error('JSON 教材必須提供正整數 level，例如 "level": 4。')
    if (data.mode != null && !['standard', 'gsat5'].includes(data.mode))
      throw Error('無法辨識 mode，請使用 gsat5 或省略此欄。')
    if (mode === 'gsat5' && data.mode == null && data.level === 5) data.mode = 'gsat5'
    return normalizeDeck(data)
  }
  const parsed = parseText(raw)
  if (mode === 'gsat5' && (levelFromTitle(parsed.title) ?? 5) === 5) {
    parsed.mode = mode
    parsed.level = 5
  }
  return normalizeDeck(parsed)
}

export const template = {
  title: '我的單字教材',
  level: 4,
  range: '1–2',
  focus: ['比較 haste 與 hasten 的用法。'],
  words: [
    {
      number: 1,
      word: 'Haste',
      pos: 'n.',
      meaning: '匆忙',
      examples: [
        {
          en: 'In his haste to catch the train, he left his wallet at home.',
          zh: '他【急著趕火車】，把錢包忘在家裡。',
          pos: 'n.',
          highlights: ['In his haste to catch the train'],
        },
      ],
      notes: ['詞族：hasty、hastily、hasten'],
    },
    {
      number: 2,
      word: 'Hasten',
      pos: 'v.',
      meaning: '加速',
      examples: [
        {
          en: 'High temperatures can hasten the melting of ice.',
          zh: '高溫會【加速冰的融化】。',
          pos: 'v.',
          highlights: ['hasten the melting of ice'],
        },
      ],
    },
  ],
  sections: [
    {
      title: '拼字重點',
      rows: [['haste / hasten', '匆忙（名詞）／加速（動詞）']],
    },
  ],
  phrases: [{ zh: '匆忙之中', en: "in one's haste" }],
}
