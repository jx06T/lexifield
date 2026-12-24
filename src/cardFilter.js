// 舊版教材用 labels，五級教材另有 marks。合併同一張卡的重複記號。
export function cardMarks(word) {
  const marks = [...(word.marks ?? []), ...(word.labels ?? [])]
  return [...new Set(marks.map((mark) => {
    const text = mark.replace(/^【|】$/g, '').trim()
    return /^(?:★|☆|星號|重點字|重要單字)$/.test(text) ? '星號' : text
  }).filter(Boolean))]
}

export const defaultCardFilter = { marks: [], status: 'all' }
export const reviewLabels = { all: '全部', unreviewed: '未複習', reviewed: '已複習' }

export function restoreCardFilter(filter) {
  if (!Array.isArray(filter?.marks) || !filter.marks.every((m) => typeof m === 'string' && m.trim()) ||
      !Object.hasOwn(reviewLabels, filter.status)) return defaultCardFilter
  return { marks: [...new Set(filter.marks)], status: filter.status }
}

export function matchesReview(status, reviewed) {
  return status === 'all' || reviewed === (status === 'reviewed')
}

export function filterCards(words, selected, status = 'all', reviewed = new Set()) {
  const rows = []
  words.forEach((word, index) => {
    if (!matchesReview(status, reviewed.has(index))) return
    if (!selected.length || cardMarks(word).some((mark) => selected.includes(mark)))
      rows.push({ word, index })
  })
  return rows
}

export function nextAfterReview(cards, index) {
  const position = cards.findIndex((row) => row.index === index)
  if (cards.length <= 1 || position < 0) return index
  return cards[(position + 1) % cards.length].index
}
