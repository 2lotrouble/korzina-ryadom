// Что показать человеку, когда акция уже прошла: итоги, напоминание и другие способы помочь.
// Здесь только то, что фонд сам опубликовал, со ссылкой на источник.

import { MIN_ANSWERS, MISSING, USEFUL, top } from '../../scripts/lib/feedback.mjs'
import feedback from '../data/feedback.json'
import storeResults from '../data/store-results.json'

const FUND = 'https://выручаем.рф'

/** Итог прошедшей акции — из новости фонда */
export interface CampaignResult {
  /** тот же номер, что у акции в data/campaign.config.json */
  id: string
  /** как назвать акцию в тексте: «октябрьской» */
  adjective: string
  dates: string[]
  tons: number
  /** «почти 120 тонн»: фонд округлил сам, точного числа нет */
  approx?: boolean
  rub: number
  stores?: number
  regions?: number
  /** когда фонд опубликовал итоги */
  published: string
  url: string
}

export const RESULTS: CampaignResult[] = [
  {
    id: '2026-10',
    adjective: 'октябрьской',
    dates: ['2026-10-22', '2026-10-23', '2026-10-24'],
    tons: 120,
    approx: true,
    rub: 22_940_141,
    stores: 1723,
    regions: 62,
    published: '2026-11-07',
    url: `${FUND}/news/itogi-korzina-dobroty-oktyabr`,
  },
  {
    id: '2026-09',
    adjective: 'сентябрьской',
    dates: ['2026-09-25', '2026-09-26'],
    tons: 109.5,
    rub: 20_946_682,
    published: '2026-10-19',
    url: `${FUND}/news/korzina-dobroty-itogi-sentyabr`,
  },
]

/**
 * Килограммы по магазинам, если фонд ими поделился: номер акции → номер магазина → кг.
 * Файл собирает команда `npm run data:results` из выгрузки фонда «адрес, кг».
 * Пока фонд публикует только общий итог, он пустой.
 */
export const STORE_KG: Record<string, Record<string, number>> = storeResults

export const resultFor = (campaignId: string) => RESULTS.find((r) => r.id === campaignId)
export const latestResult = () => RESULTS[0]

/** Сколько в среднем собирал один магазин: только если фонд назвал число магазинов */
export function averageKg(result: CampaignResult): number | null {
  if (!result.stores) return null
  return Math.round((result.tons * 1000) / result.stores / 5) * 5
}

const pad = (n: number) => String(n).padStart(2, '0')
const toDate = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
const toText = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function addDays(date: string, days: number): string {
  const d = toDate(date)
  d.setDate(d.getDate() + days)
  return toText(d)
}

const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000)

/** Через сколько дней после акции фонд обычно публикует итоги: медиана по прошлым акциям */
export function resultDelayDays(): number {
  const delays = RESULTS.map((r) => daysBetween(r.dates[r.dates.length - 1], r.published)).sort((a, b) => a - b)
  return delays.length ? delays[Math.floor((delays.length - 1) / 2)] : 14
}

/** Когда стоит заглянуть за итогами: последний день акции плюс обычная задержка */
export const expectedResultDate = (lastDay: string) => addDays(lastDay, resultDelayDays())

/**
 * Осенью 2026 года акции шли с шагом 27–28 дней: 25 сентября, 22 октября, 19 ноября.
 * Напоминаем через три недели после начала прошлой — за неделю до ожидаемой даты.
 */
export const nextCheckDate = (firstDay: string) => addDays(firstDay, 21)

export interface Way {
  id: string
  title: string
  text: string
  link: string
  url: string
  /** после этой даты способ больше не показываем */
  until?: string
}

/** Как помочь, когда волонтёров в магазине нет. Всё — действующие программы фонда. */
export const WAYS: Way[] = [
  {
    id: 'round',
    title: 'Округлите чек в приложении',
    text: 'В приложениях «Пятёрочка» и «Перекрёсток» можно округлять сумму заказа — разница уходит в фонд на продуктовые наборы. В октябре так помогли 424 000 человек.',
    link: 'Как включить округление',
    url: `${FUND}/news/okruglenie-zakaza`,
  },
  {
    id: 'newyear',
    title: 'Праздник на стол',
    text: 'Новогодний сбор фонда: на пожертвования семьям с детьми покупают продуктовые сертификаты к праздничному столу. В прошлом году их получили 8 344 семьи.',
    link: 'Сайт акции',
    url: 'https://праздникнастол.рф',
    until: '2027-01-20',
  },
  {
    id: 'news',
    title: 'Следите за датой следующей акции',
    text: 'Фонд объявляет о «Корзине доброты» в новостях на сайте и в своём канале в Telegram — обычно накануне или в день начала.',
    link: 'Канал фонда',
    url: 'https://t.me/vyruchaem',
  },
]

export const activeWays = (today: string) => WAYS.filter((way) => !way.until || today <= way.until)

const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n')

/** Напоминание на целый день: календарь покажет его утром */
export function reminderIcs(uid: string, date: string, title: string, description: string, stamp: string): string {
  const day = date.replace(/-/g, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//korzina-ryadom//RU',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}@korzina-ryadom`,
    `DTSTAMP:${stamp.replace(/-/g, '')}T000000`,
    `DTSTART;VALUE=DATE:${day}`,
    `SUMMARY:${icsEscape(title)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:PT9H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}

/** «почти 120 тонн», «109,5 тонны», «61 тонна» */
export function tonsText(result: CampaignResult): string {
  const n = result.tons
  const d = n % 10
  const dd = n % 100
  const unit = !Number.isInteger(n) ? 'тонны' : d === 1 && dd !== 11 ? 'тонна' : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 'тонны' : 'тонн'
  return `${result.approx ? 'почти ' : ''}${String(n).replace('.', ',')} ${unit}`
}

/** Прошедшие акции от давней к недавней — чтобы показать, с каким шагом они идут */
export const pastRanges = (exceptId: string) => RESULTS.filter((r) => r.id !== exceptId).map((r) => r.dates).reverse()

/** Что известно об итоге магазина: точная цифра, средняя по акции или пока ничего */
export type StoreOutcome =
  | { kind: 'exact'; kg: number; result: CampaignResult | undefined }
  | { kind: 'average'; kg: number; result: CampaignResult }
  | { kind: 'total'; result: CampaignResult }
  | { kind: 'waiting'; expected: string; reference: CampaignResult | undefined }

export function storeOutcome(campaignId: string, storeId: string, lastDay: string): StoreOutcome {
  const result = resultFor(campaignId)
  const exact = STORE_KG[campaignId]?.[storeId]
  if (exact !== undefined) return { kind: 'exact', kg: exact, result }
  if (!result) return { kind: 'waiting', expected: expectedResultDate(lastDay), reference: latestResult() }
  const kg = averageKg(result)
  return kg === null ? { kind: 'total', result } : { kind: 'average', kg, result }
}

/** Сводка отзывов получателей по акции: её собирает команда `npm run data:feedback` из таблиц кураторов */
export interface FeedbackSummary {
  n: number
  useful: number[]
  missing: number[]
}

const FEEDBACK: Record<string, FeedbackSummary | undefined> = feedback

/** Условные числа для режима «пример»: показывают, как выглядит сводка, а не что ответили люди */
export const EXAMPLE_FEEDBACK: FeedbackSummary = { n: 64, useful: [22, 31, 38, 12, 19, 9, 14, 6], missing: [3, 6, 5, 4, 8, 4, 12, 2, 29, 21, 16] }

export interface FeedbackView {
  n: number
  useful: { name: string; count: number }[]
  missing: { name: string; count: number }[]
}

export function feedbackView(summary: FeedbackSummary | undefined): FeedbackView | null {
  if (!summary || summary.n < MIN_ANSWERS) return null
  return { n: summary.n, useful: top(summary.useful, USEFUL), missing: top(summary.missing, MISSING) }
}

/** Что ответили получатели наборов этой акции; null, пока ответов меньше десяти */
export const feedbackFor = (campaignId: string) => feedbackView(FEEDBACK[campaignId])

/**
 * Сколько килограммов ждать от магазина при вывозе: его собственная цифра, если фонд ею поделился,
 * иначе средний сбор одного магазина по последней акции, для которой фонд назвал число магазинов.
 */
export function expectedKg(campaignId: string, storeId: string): { kg: number; exact: boolean } | null {
  const exact = STORE_KG[campaignId]?.[storeId]
  if (exact !== undefined) return { kg: exact, exact: true }
  for (const result of RESULTS) {
    const kg = averageKg(result)
    if (kg !== null) return { kg, exact: false }
  }
  return null
}
