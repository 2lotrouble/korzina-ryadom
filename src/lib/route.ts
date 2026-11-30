// Маршрут вывоза: в каком порядке объехать магазины после акции, чтобы забрать собранные продукты.
// Работает только с открытыми данными — адресами магазинов из таблицы фонда. Дороги сайт не знает:
// порядок считается по расстоянию по прямой, а точный путь и время строит навигатор.

import { distanceKm, type LatLon } from './data'

/** Дорога длиннее прямой: для города берём запас 30% — это оценка, а не измерение */
export const ROAD_FACTOR = 1.3

/** Сколько точек отдаём навигатору в одной ссылке: длинный маршрут делится на части */
export const LINK_POINTS = 8

interface Plan {
  /** номера остановок в порядке объезда */
  order: number[]
  /** расстояние по прямой до каждой остановки от предыдущей, км; при возврате — ещё один отрезок до старта */
  legs: number[]
  /** вся длина по прямой, км */
  straightKm: number
  /** оценка по дорогам, км */
  roadKm: number
}

function pathLegs(start: LatLon, stops: LatLon[], order: number[], roundTrip: boolean): number[] {
  const legs: number[] = []
  let previous = start
  for (const i of order) {
    legs.push(distanceKm(previous, stops[i]))
    previous = stops[i]
  }
  if (roundTrip && order.length) legs.push(distanceKm(previous, start))
  return legs
}

/**
 * Порядок объезда: сначала «ближайший сосед», потом улучшение разворотами (2-opt) и переносами (or-opt),
 * пока маршрут сокращается. Для десятков магазинов одного города этого достаточно; лучший из всех возможных
 * маршрутов так не гарантируется.
 */
export function planRoute(start: LatLon, stops: LatLon[], roundTrip: boolean): Plan {
  const left = stops.map((_, i) => i)
  const order: number[] = []
  let current = start
  while (left.length) {
    let best = 0
    for (let k = 1; k < left.length; k++) if (distanceKm(current, stops[left[k]]) < distanceKm(current, stops[left[best]])) best = k
    const [next] = left.splice(best, 1)
    order.push(next)
    current = stops[next]
  }

  const d = (a: LatLon, b: LatLon | null) => (b ? distanceKm(a, b) : 0)
  /** точка на k-м месте маршрута: до первой остановки — склад, после последней — склад или ничего */
  const at = (list: number[], k: number): LatLon | null => (k < 0 ? start : k < list.length ? stops[list[k]] : roundTrip ? start : null)

  /** 2-opt: разворачиваем кусок маршрута, если от этого он становится короче */
  function reverseStep(): boolean {
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const a = at(order, i - 1)!
        const b = at(order, i)!
        const c = at(order, j)!
        const e = at(order, j + 1)
        if (d(a, c) + d(b, e) - d(a, b) - d(c, e) < -1e-9) {
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse())
          return true
        }
      }
    }
    return false
  }

  /**
   * or-opt: переносим одну-три соседние остановки в другое место маршрута, в любом направлении.
   * Нужен там, где разворот не помогает: например, когда выгоднее сначала заехать в магазины по другую сторону от склада.
   */
  function moveStep(): boolean {
    for (let size = 1; size <= Math.min(3, order.length - 1); size++) {
      for (let i = 0; i + size <= order.length; i++) {
        const segment = order.slice(i, i + size)
        const rest = [...order.slice(0, i), ...order.slice(i + size)]
        const first = stops[segment[0]]
        const last = stops[segment[size - 1]]
        const before = at(order, i - 1)!
        const after = at(order, i + size)
        const saved = d(before, first) + d(last, after) - (after ? d(before, after) : 0)
        for (let k = 0; k <= rest.length; k++) {
          const left = at(rest, k - 1)!
          const right = at(rest, k)
          const gap = right ? d(left, right) : 0
          const straight = d(left, first) + d(last, right) - gap
          const reversed = d(left, last) + d(first, right) - gap
          if (Math.min(straight, reversed) - saved < -1e-9 && !(k === i && straight <= reversed)) {
            order.splice(0, order.length, ...rest.slice(0, k), ...(straight <= reversed ? segment : [...segment].reverse()), ...rest.slice(k))
            return true
          }
        }
      }
    }
    return false
  }

  for (let step = 0; step < 4000 && (reverseStep() || moveStep()); step++);

  const legs = pathLegs(start, stops, order, roundTrip)
  const straightKm = legs.reduce((sum, km) => sum + km, 0)
  return { order, legs, straightKm, roadKm: straightKm * ROAD_FACTOR }
}

const point = (p: LatLon) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`

/**
 * Ссылки на маршрут в Яндекс Картах. Длинный маршрут делится на части,
 * каждая следующая начинается там, где закончилась предыдущая.
 */
export function yandexLinks(points: LatLon[], chunk = LINK_POINTS): string[] {
  if (points.length < 2) return []
  const links: string[] = []
  for (let from = 0; from < points.length - 1; from += chunk - 1) {
    const part = points.slice(from, from + chunk)
    links.push(`https://yandex.ru/maps/?rtext=${part.map(point).join('~')}&rtt=auto`)
  }
  return links
}

/** Какая машина нужна. Пороги — ориентир для планирования, а не грузоподъёмность по паспорту. */
export function vehicleHint(kg: number): string {
  if (kg <= 0) return 'Вес неизвестен'
  if (kg <= 350) return 'Хватит легкового автомобиля'
  if (kg <= 1500) return 'Нужен фургон вроде «Газели» или два рейса на легковом'
  return 'Нужен грузовик или несколько рейсов фургона'
}

/** «3,2 км», «0,4 км», «12 км» */
export const kmText = (km: number) => (km >= 10 ? `${Math.round(km)} км` : `${km.toFixed(1).replace('.', ',')} км`)

export interface SheetStop {
  title: string
  note: string
}

/** Маршрут текстом — чтобы отправить водителю в мессенджер */
export function routeText(title: string, startLabel: string, stops: SheetStop[], summary: string, roundTrip: boolean): string {
  const lines = stops.map((stop, i) => `${i + 1}. ${stop.title}${stop.note ? ` — ${stop.note}` : ''}`)
  return [title, `Старт: ${startLabel}`, ...lines, ...(roundTrip ? [`Возврат: ${startLabel}`] : []), summary].join('\n')
}
