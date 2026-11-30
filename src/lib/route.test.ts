import { describe, expect, it } from 'vitest'
import { distanceKm, type LatLon } from './data'
import { kmText, planRoute, routeText, vehicleHint, yandexLinks } from './route'

// точки на одной широте: 0,01° долготы на 54,6° с.ш. — около 0,64 км
const at = (step: number, north = 0): LatLon => ({ lat: 54.6 + north * 0.01, lon: 39.7 + step * 0.01 })
const length = (start: LatLon, stops: LatLon[], order: number[], roundTrip: boolean) => {
  const path = [start, ...order.map((i) => stops[i]), ...(roundTrip ? [start] : [])]
  return path.slice(1).reduce((sum, p, i) => sum + distanceKm(path[i], p), 0)
}

describe('порядок объезда магазинов', () => {
  it('точки на одной улице объезжает подряд', () => {
    const stops = [at(3), at(1), at(4), at(2)]
    expect(planRoute(at(0), stops, false).order).toEqual([1, 3, 0, 2])
  })

  it('заезжает в каждый магазин ровно один раз', () => {
    const stops = Array.from({ length: 25 }, (_, i) => at((i * 7) % 11, (i * 5) % 9))
    const { order } = planRoute(at(0), stops, true)
    expect([...order].sort((a, b) => a - b)).toEqual(stops.map((_, i) => i))
  })

  it('без возврата сначала заезжает в магазины по другую сторону от склада', () => {
    // «ближайший сосед» уехал бы вправо до конца и вернулся за двумя левыми точками через весь город
    const stops = [at(1), at(2), at(3), at(-1.4), at(-2.4), at(4)]
    const plan = planRoute(at(0), stops, false)
    const greedy = [0, 1, 2, 5, 3, 4]
    expect(plan.straightKm).toBeLessThan(length(at(0), stops, greedy, false) * 0.9)
    expect(plan.order.slice(0, 2).sort()).toEqual([3, 4])
  })

  it('не делает маршрут длиннее «ближайшего соседа» на случайных точках', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let round = 0; round < 20; round++) {
      const stops = Array.from({ length: 30 }, () => at(random() * 20, random() * 20))
      const greedy: number[] = []
      const left = stops.map((_, i) => i)
      let current = at(0)
      while (left.length) {
        left.sort((a, b) => distanceKm(current, stops[a]) - distanceKm(current, stops[b]))
        current = stops[left[0]]
        greedy.push(left.shift()!)
      }
      for (const roundTrip of [true, false]) {
        const plan = planRoute(at(0), stops, roundTrip)
        expect(plan.straightKm).toBeLessThanOrEqual(length(at(0), stops, greedy, roundTrip) + 1e-9)
        expect([...plan.order].sort((a, b) => a - b)).toEqual(stops.map((_, i) => i))
      }
    }
  })

  it('длина маршрута равна сумме отрезков, а оценка по дорогам больше прямой', () => {
    const stops = [at(2, 1), at(5, 3), at(1, 4)]
    const plan = planRoute(at(0), stops, true)
    expect(plan.legs.length).toBe(4)
    expect(plan.straightKm).toBeCloseTo(length(at(0), stops, plan.order, true), 6)
    expect(plan.roadKm).toBeGreaterThan(plan.straightKm)
  })

  it('без возврата последний отрезок до склада не считает', () => {
    const stops = [at(2), at(4)]
    expect(planRoute(at(0), stops, false).legs.length).toBe(2)
    expect(planRoute(at(0), stops, true).straightKm).toBeCloseTo(planRoute(at(0), stops, false).straightKm * 2, 6)
  })

  it('пустой список — пустой маршрут', () => {
    expect(planRoute(at(0), [], true)).toMatchObject({ order: [], legs: [], straightKm: 0 })
  })
})

describe('ссылки для навигатора', () => {
  const points = Array.from({ length: 12 }, (_, i) => at(i))

  it('короткий маршрут — одна ссылка со всеми точками по порядку', () => {
    const [link, ...rest] = yandexLinks(points.slice(0, 3))
    expect(rest).toEqual([])
    expect(link).toBe('https://yandex.ru/maps/?rtext=54.600000,39.700000~54.600000,39.710000~54.600000,39.720000&rtt=auto')
  })

  it('длинный делит на части, и каждая начинается там, где закончилась предыдущая', () => {
    const links = yandexLinks(points, 8)
    expect(links.length).toBe(2)
    const parts = links.map((link) => new URL(link).searchParams.get('rtext')!.split('~'))
    expect(parts[0].length).toBe(8)
    expect(parts[1][0]).toBe(parts[0][7])
    expect(parts[0].length + parts[1].length - 1).toBe(12)
  })

  it('из одной точки маршрут не построить', () => {
    expect(yandexLinks(points.slice(0, 1))).toEqual([])
  })
})

describe('маршрутный лист', () => {
  it('подсказывает машину по весу', () => {
    expect(vehicleHint(280)).toContain('легкового')
    expect(vehicleHint(840)).toContain('Газели')
    expect(vehicleHint(4000)).toContain('грузовик')
    expect(vehicleHint(0)).toBe('Вес неизвестен')
  })

  it('пишет расстояния по-русски', () => {
    expect(kmText(0.44)).toBe('0,4 км')
    expect(kmText(3.25)).toBe('3,3 км')
    expect(kmText(12.4)).toBe('12 км')
  })

  it('собирает текст для водителя', () => {
    const text = routeText('Вывоз, Рязань', 'склад', [{ title: 'Пятёрочка, ул. Мира, 1', note: 'после 20:00' }, { title: 'Перекрёсток, ул. Ленина, 2', note: '' }], 'Всего 2 остановки', true)
    expect(text.split('\n')).toEqual(['Вывоз, Рязань', 'Старт: склад', '1. Пятёрочка, ул. Мира, 1 — после 20:00', '2. Перекрёсток, ул. Ленина, 2', 'Возврат: склад', 'Всего 2 остановки'])
  })
})
