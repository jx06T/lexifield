import rules from './data/contrast-prompt.md?raw'
import example from './data/contrast-example.json'
import { bankCard, cardKey } from './contrast.js'

export const contrastRules = rules + '\n\n格式範例\n' + JSON.stringify({
  mode: 'contrast', words: example.words.slice(0, 1),
}, null, 2)

export function quizPrompt(deck, id, store) {
  const mistakes = new Map()
  for (const a of store.attempts) {
    if (a.deckId !== id || a.correct || a.invalid) continue
    const key = cardKey(id, a.index)
    const terms = mistakes.get(key) ?? new Set()
    terms.add(a.distractor)
    mistakes.set(key, terms)
  }
  const words = deck.words.map((w, index) => {
    const card = bankCard(store, id, index, w)
    return {
      number: w.number, word: w.word, pos: w.pos, meaning: w.meaning,
      marks: w.marks ?? w.labels, goal: w.goal, spelling: w.spelling,
      examples: w.blocks.filter((b) => b.kind === 'example').map((b) => b.en),
      related: card.related, used: card.questions?.map((q) => q.prompt),
      mistakes: [...(mistakes.get(cardKey(id, index)) ?? [])],
    }
  })
  return contrastRules + '\n\n本次來源（只回傳新增的關聯與題目，沿用 deckId）\n' +
    JSON.stringify({ deckId: id, level: deck.level, batch: deck.batch, words })
}
