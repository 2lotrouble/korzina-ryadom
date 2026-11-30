// Отзыв получателя о наборе: что пригодилось и чего не хватило.
// Сервера нет, поэтому ответ превращается в короткий код. Его можно показать сотруднику,
// отправить в чат или собрать на телефоне куратора, а фонд потом сводит коды в одну таблицу.
// В коде нет ничего о человеке: только акция, тип семьи и отмеченные продукты.

/** Что могло лежать в наборе. Порядок менять нельзя: по нему собран код ответа. */
export const USEFUL = ['Крупы и макароны', 'Мясные консервы', 'Рыбные консервы', 'Фасоль и овощные консервы', 'Масло', 'Чай и сахар', 'Детское питание', 'Сладкое']

/** Чего могло не хватить: то же самое и то, чего в наборах обычно нет */
export const MISSING = [...USEFUL, 'Молочное', 'Овощи и фрукты', 'Средства гигиены']

export const WHO = ['Не указано', 'Живу один или одна', 'Семья с детьми', 'Другое']

/** Больше трёх отметок не принимаем: иначе «пригодилось всё» ничего не говорит */
export const MAX_CHOICES = 3

/** Сводку показываем, только когда ответов достаточно, чтобы по ней нельзя было узнать одну семью */
export const MIN_ANSWERS = 10

const VERSION = 1
const CODE_RE = /KR(\d)-(\d{4})-([0-3])-([0-9a-z]{1,3})-([0-9a-z]{1,3})-([0-9a-z]{3})-([0-9a-z])/gi

const toMask = (indexes) => indexes.reduce((mask, i) => mask | (1 << i), 0)
const fromMask = (mask, size) => Array.from({ length: size }, (_, i) => i).filter((i) => mask & (1 << i))

/** Контрольный знак: ловит опечатку, если код переписывали с экрана вручную */
function check(text) {
  let h = 7
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 36
  return h.toString(36)
}

/** Случайная метка, чтобы два одинаковых ответа разных людей не слиплись, а один и тот же код не посчитался дважды */
export function randomMark() {
  return Array.from({ length: 3 }, () => Math.floor(Math.random() * 36).toString(36)).join('')
}

/**
 * @param {{ campaign: string, who?: number, useful: number[], missing: number[], mark?: string }} answer campaign — «2026-11»
 * @returns {string} например KR1-2611-2-6-300-k4z-f
 */
export function encodeAnswer({ campaign, who = 0, useful, missing, mark = randomMark() }) {
  const body = `KR${VERSION}-${campaign.slice(2, 4)}${campaign.slice(5, 7)}-${who}-${toMask(useful.slice(0, MAX_CHOICES)).toString(36)}-${toMask(missing.slice(0, MAX_CHOICES)).toString(36)}-${mark}`
  return `${body}-${check(body.toLowerCase())}`.toUpperCase()
}

/**
 * @typedef {{ code: string, campaign: string, who: number, useful: number[], missing: number[] }} Answer
 */

/**
 * Находит все коды в тексте: в переписке чата, в таблице, в чём угодно. Битые и повторные пропускает.
 * @param {string} text
 * @returns {{ answers: Answer[], broken: number }}
 */
export function findAnswers(text) {
  const seen = new Set()
  /** @type {Answer[]} */
  const answers = []
  let broken = 0
  for (const m of String(text ?? '').matchAll(CODE_RE)) {
    const code = m[0].toUpperCase()
    const body = code.slice(0, code.lastIndexOf('-')).toLowerCase()
    const usefulMask = parseInt(m[4], 36)
    const missingMask = parseInt(m[5], 36)
    const valid = Number(m[1]) === VERSION && check(body) === m[7].toLowerCase() && usefulMask < 1 << USEFUL.length && missingMask < 1 << MISSING.length
    if (!valid) {
      broken++
      continue
    }
    if (seen.has(code)) continue
    seen.add(code)
    answers.push({
      code,
      campaign: `20${m[2].slice(0, 2)}-${m[2].slice(2)}`,
      who: Number(m[3]),
      useful: fromMask(usefulMask, USEFUL.length),
      missing: fromMask(missingMask, MISSING.length),
    })
  }
  return { answers, broken }
}

/**
 * Сводит ответы одной акции: сколько человек что отметили.
 * @param {Answer[]} answers
 * @param {string} [campaign] без неё считаются все ответы
 * @returns {{ n: number, who: number[], useful: number[], missing: number[] }}
 */
export function tally(answers, campaign) {
  const sum = { n: 0, who: WHO.map(() => 0), useful: USEFUL.map(() => 0), missing: MISSING.map(() => 0) }
  for (const answer of answers) {
    if (campaign && answer.campaign !== campaign) continue
    sum.n++
    sum.who[answer.who]++
    for (const i of answer.useful) sum.useful[i]++
    for (const i of answer.missing) sum.missing[i]++
  }
  return sum
}

/**
 * Самые частые ответы, без нулевых.
 * @param {number[]} counts
 * @param {string[]} names
 * @param {number} [limit]
 * @returns {{ name: string, count: number }[]}
 */
export function top(counts, names, limit = 3) {
  return counts
    .map((count, i) => ({ name: names[i], count }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || names.indexOf(a.name) - names.indexOf(b.name))
    .slice(0, limit)
}

/**
 * Таблица для фонда: по строке на ответ, открывается в Excel.
 * @param {Answer[]} answers
 * @returns {string}
 */
export function answersCsv(answers) {
  const rows = answers.map((a) => [a.campaign, WHO[a.who], a.useful.map((i) => USEFUL[i]).join(', '), a.missing.map((i) => MISSING[i]).join(', '), a.code])
  return [['Акция', 'Кто получил', 'Пригодилось', 'Не хватило', 'Код ответа'], ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\r\n')
}
