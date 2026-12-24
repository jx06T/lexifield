// 舊版教材用 labels，五級教材另有 marks。合併同一張卡的重複記號。
export function cardMarks(word) {
  const marks = [...(word.marks ?? []), ...(word.labels ?? [])]
  return [...new Set(marks.map((mark) => {
    const text = mark.replace(/^【|】$/g, '').trim()
    return /^(?:★|☆|星號|重點字|重要單字)$/.test(text) ? '星號' : text
  }).filter(Boolean))]
}

export function filterCards(words, selected) {
  const rows = []
  words.forEach((word, index) => {
    if (!selected.length || cardMarks(word).some((mark) => selected.includes(mark)))
      rows.push({ word, index })
  })
  return rows
}
