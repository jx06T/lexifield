import source from './data/level4-round12.txt?raw'
import { normalizeDeck, parseMaterial } from './material.js'
import { abilities, skillQuizKey } from './goals.js'
import { restoreQuiz } from './quiz.js'
import { restoreCardFilter } from './cardFilter.js'

const glossary = {
  Haste: ['n.', '匆忙', '/heɪst/'],
  Hasten: ['v.', '加速、促使提早發生', '/ˈheɪsən/'],
  Fasten: ['v.', '繫緊、固定', '/ˈfæsən/'],
  Hatred: ['n.', '憎恨、仇恨'],
  Hawk: ['n.', '鷹；鷹派人士'],
  Helicopter: ['n.', '直升機'],
  Herd: ['n.', '獸群'],
  Hesitation: ['n.', '猶豫'],
  Hive: ['n.', '蜂巢；熱鬧忙碌的場所'],
  Homeland: ['n.', '故鄉、祖國'],
  Hook: ['n. / v.', '鉤子；吸引'],
  Horizon: ['n.', '地平線；視野'],
  Horrify: ['v.', '使人驚恐'],
  Hose: ['n.', '軟管、水管'],
  Household: ['n. / adj.', '家庭；家庭用的'],
  Housework: ['n.', '家事'],
  Humanity: ['n.', '人類；人性、人道精神'],
  Humidity: ['n.', '濕度'],
  Hurricane: ['n.', '颶風'],
  Hush: ['v. / n.', '使安靜；寂靜'],
  Hydrogen: ['n.', '氫'],
  Identical: ['adj.', '完全相同的'],
  Identification: ['n.', '身分證明；辨識'],
  Identify: ['v.', '辨認、找出'],
  Idiom: ['n.', '慣用語'],
  Idle: ['adj. / v.', '閒置的；怠速運轉'],
  Idol: ['n.', '偶像、神像'],
  Ignorance: ['n.', '無知'],
  Ignorant: ['adj.', '無知的、不知情的'],
  Illustrate: ['v.', '舉例說明；繪製插圖'],
  Illustration: ['n.', '插圖；說明、例證'],
  Imaginary: ['adj.', '想像的、虛構的'],
  Imaginative: ['adj.', '富有想像力的'],
  Imitate: ['v.', '模仿'],
  Imitation: ['n.', '模仿；仿製品'],
  Immigrant: ['n.', '移民'],
  Immigrate: ['v.', '移居外國'],
  Immigration: ['n.', '移民、移入'],
  Impact: ['n. / v.', '影響；撞擊'],
  Imply: ['v.', '暗示、意味著'],
  Impression: ['n.', '印象；壓痕'],
  Impulse: ['n.', '衝動；脈衝、衝量'],
  Incident: ['n.', '事件'],
  Indication: ['n.', '跡象、徵兆'],
}
export const sample = parseMaterial(source)
sample.words.forEach((w) => {
  const [pos, meaning, ipa = ''] = glossary[w.word]
  Object.assign(w, { pos, meaning, ipa })
})
export const prefix = 'lexifield.v1.'
export const defaults = { lang: 'en-US', voice: '', rate: 1, warmupSeconds: 1 }
export function read(key, fallback) {
  const raw = localStorage.getItem(prefix + key)
  return raw === null ? fallback : JSON.parse(raw)
}
export function save(key, value) {
  localStorage.setItem(prefix + key, JSON.stringify(value))
}

export function loadQuiz(storageKey, questionCount) {
  try {
    return restoreQuiz(read(storageKey, null), questionCount)
  } catch {
    return restoreQuiz(null, questionCount)
  }
}
export function removeDeckProgress(id) {
  localStorage.removeItem(prefix + 'progress.' + id)
  localStorage.removeItem(prefix + 'quiz.' + id)
  localStorage.removeItem(prefix + 'notes.' + id)
  localStorage.removeItem(prefix + 'quizSkill.' + id)
  for (const skill of Object.keys(abilities))
    localStorage.removeItem(prefix + skillQuizKey(id, skill))
}
export function readCustomDecks() {
  return read('decks', []).map(({ id, data }) => ({
    id,
    data: normalizeDeck(data),
  }))
}
export function loadLibrary() {
  try {
    const decks = [{ id: 'sample', data: sample }, ...readCustomDecks()]
    const id = read('active', 'sample')
    return {
      decks,
      id: decks.find((d) => d.id === id)?.id || 'sample',
      settings: { ...defaults, ...read('settings', {}) },
    }
  } catch {
    return {
      decks: [{ id: 'sample', data: sample }],
      id: 'sample',
      settings: defaults,
      error: '本機資料無法讀取，已開啟範例教材。請檢查瀏覽器儲存設定。',
    }
  }
}
export function loadProgress(id, count) {
  try {
    const p = read('progress.' + id, {})
    return {
      index: Math.max(
        0,
        Math.min(count - 1, Number.isInteger(p?.index) ? p.index : 0),
      ),
      saved: Array.isArray(p?.saved) ? p.saved : [],
      ...(p?.cardFilter && { cardFilter: restoreCardFilter(p.cardFilter) }),
      ...(p?.visits && typeof p.visits === 'object' && { visits: p.visits }),
      ...(Array.isArray(p?.reviewed) && {
        reviewed: [...new Set(p.reviewed.filter((i) => Number.isInteger(i) && i >= 0 && i < count))],
      }),
    }
  } catch {
    return { index: 0, saved: [] }
  }
}
