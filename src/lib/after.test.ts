import { describe, expect, it } from 'vitest'
import { activeWays, addDays, averageKg, EXAMPLE_FEEDBACK, expectedResultDate, feedbackFor, feedbackView, nextCheckDate, pastRanges, reminderIcs, RESULTS, resultFor, storeOutcome, tonsText } from './after'
import { hasProtein, PRESETS } from './basket'

describe('итоги прошедших акций', () => {
  const october = resultFor('2026-10')!

  it('знает итог октябрьской акции и не выдумывает итог ноябрьской', () => {
    expect(october.stores).toBe(1723)
    expect(resultFor('2026-11')).toBeUndefined()
  })

  it('считает средний сбор магазина, только когда фонд назвал число магазинов', () => {
    expect(averageKg(october)).toBe(70)
    expect(averageKg(resultFor('2026-09')!)).toBeNull()
  })

  it('склоняет тонны', () => {
    expect(tonsText(october)).toBe('почти 120 тонн')
    expect(tonsText(resultFor('2026-09')!)).toBe('109,5 тонны')
    expect(tonsText({ ...october, tons: 61, approx: false })).toBe('61 тонна')
    expect(tonsText({ ...october, tons: 62, approx: false })).toBe('62 тонны')
  })

  it('свежие итоги идут первыми, а даты прошлых акций — от давней к недавней', () => {
    expect(RESULTS.map((r) => r.id)).toEqual([...RESULTS.map((r) => r.id)].sort().reverse())
    expect(pastRanges('2026-11').map((dates) => dates[0])).toEqual(['2026-09-25', '2026-10-22'])
  })
})

describe('когда ждать итогов и следующей акции', () => {
  it('переходит через границу месяца и года', () => {
    expect(addDays('2026-11-22', 14)).toBe('2026-12-06')
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08')
  })

  it('итоги ждём через столько дней, через сколько фонд публиковал их раньше', () => {
    expect(expectedResultDate('2026-11-22')).toBe('2026-12-06')
  })

  it('о следующей акции напоминаем через три недели после начала прошлой', () => {
    expect(nextCheckDate('2026-11-19')).toBe('2026-12-10')
  })
})

describe('что показать на странице «Спасибо»', () => {
  it('пока фонд не подвёл итоги — ждём и показываем прошлую акцию для сравнения', () => {
    expect(storeOutcome('2026-11', 'any', '2026-11-22')).toMatchObject({ kind: 'waiting', expected: '2026-12-06', reference: { id: '2026-10' } })
  })

  it('когда есть общий итог и число магазинов — показываем среднее', () => {
    expect(storeOutcome('2026-10', 'any', '2026-10-24')).toMatchObject({ kind: 'average', kg: 70 })
  })

  it('когда числа магазинов нет — только общий итог', () => {
    expect(storeOutcome('2026-09', 'any', '2026-09-26')).toMatchObject({ kind: 'total' })
  })
})

describe('как помочь между акциями', () => {
  it('новогодний сбор исчезает после 20 января', () => {
    expect(activeWays('2026-12-01').map((w) => w.id)).toContain('newyear')
    expect(activeWays('2027-01-20').map((w) => w.id)).toContain('newyear')
    expect(activeWays('2027-01-21').map((w) => w.id)).not.toContain('newyear')
  })

  it('округление чека есть всегда', () => {
    expect(activeWays('2027-06-01').map((w) => w.id)).toContain('round')
  })
})

describe('напоминание в календарь', () => {
  const ics = reminderIcs('result-2026-11', '2026-12-06', 'Итоги; сколько собрали', 'Строка 1\nСтрока 2, с запятой', '2026-11-24')

  it('событие на целый день с нужной датой', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261206')
    expect(ics).toContain('UID:result-2026-11@korzina-ryadom')
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })

  it('экранирует запятые, точки с запятой и переводы строк', () => {
    expect(ics).toContain('SUMMARY:Итоги\\; сколько собрали')
    expect(ics).toContain('DESCRIPTION:Строка 1\\nСтрока 2\\, с запятой')
  })
})

describe('белок в наборах', () => {
  it('во всех готовых наборах от 150 ₽ есть мясо, рыба или фасоль', () => {
    for (const id of ['base', 'dinner', 'week']) expect(hasProtein(PRESETS.find((p) => p.id === id)!.items)).toBe(true)
  })

  it('пачка гречки — это ещё не белок', () => {
    expect(hasProtein({ grechka: 1 })).toBe(false)
  })
})

describe('отзывы получателей на странице «Спасибо»', () => {
  it('пока ответов меньше десяти, сводку не показываем', () => {
    expect(feedbackView(undefined)).toBeNull()
    expect(feedbackView({ n: 9, useful: [9, 0, 0, 0, 0, 0, 0, 0], missing: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })).toBeNull()
  })

  it('показывает три самых частых ответа', () => {
    const view = feedbackView(EXAMPLE_FEEDBACK)!
    expect(view.n).toBe(64)
    expect(view.useful.map((x) => x.name)).toEqual(['Рыбные консервы', 'Мясные консервы', 'Крупы и макароны'])
    expect(view.missing.map((x) => x.name)).toEqual(['Молочное', 'Овощи и фрукты', 'Средства гигиены'])
  })

  it('настоящих отзывов по ноябрьской акции пока нет', () => {
    expect(feedbackFor('2026-11')).toBeNull()
  })
})
