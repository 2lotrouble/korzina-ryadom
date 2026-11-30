import { describe, expect, it } from 'vitest'
import { MAX_CHOICES, MIN_ANSWERS, MISSING, USEFUL, answersCsv, encodeAnswer, findAnswers, tally, top } from './feedback.mjs'

const answer = (over = {}) => ({ campaign: '2026-11', who: 2, useful: [1, 2], missing: [8, 9], mark: 'k4z', ...over })

describe('код ответа получателя', () => {
  it('собирается и читается обратно без потерь', () => {
    const code = encodeAnswer(answer())
    expect(code).toMatch(/^KR1-2611-2-[0-9A-Z]+-[0-9A-Z]+-K4Z-[0-9A-Z]$/)
    expect(findAnswers(code).answers).toEqual([{ code, campaign: '2026-11', who: 2, useful: [1, 2], missing: [8, 9] }])
  })

  it('в коде нет ничего, кроме акции, типа семьи и отмеченных продуктов', () => {
    expect(encodeAnswer(answer()).length).toBeLessThanOrEqual(24)
  })

  it('пустой ответ тоже допустим: человек мог всё пропустить', () => {
    const [found] = findAnswers(encodeAnswer({ campaign: '2026-12', useful: [], missing: [] })).answers
    expect(found).toMatchObject({ campaign: '2026-12', who: 0, useful: [], missing: [] })
  })

  it('больше трёх отметок не принимает', () => {
    const [found] = findAnswers(encodeAnswer(answer({ useful: [0, 1, 2, 3, 4] }))).answers
    expect(found.useful.length).toBe(MAX_CHOICES)
  })

  it('понимает последний пункт каждого списка', () => {
    const [found] = findAnswers(encodeAnswer(answer({ useful: [USEFUL.length - 1], missing: [MISSING.length - 1] }))).answers
    expect(found.useful).toEqual([USEFUL.length - 1])
    expect(found.missing).toEqual([MISSING.length - 1])
  })
})

describe('коды из переписки и таблиц', () => {
  const a = encodeAnswer(answer({ mark: 'aaa' }))
  const b = encodeAnswer(answer({ mark: 'bbb', useful: [0], missing: [] }))

  it('находит коды в сплошном тексте, в любом регистре, и не считает повтор дважды', () => {
    const chat = `Мария: Мой ответ о продуктовом наборе: ${a}\nhttp://site/?view=feedback\nПётр: ${b.toLowerCase()} спасибо!\nМария: ещё раз ${a}`
    const { answers, broken } = findAnswers(chat)
    expect(answers.map((x) => x.code)).toEqual([a, b])
    expect(broken).toBe(0)
  })

  it('два человека с одинаковыми ответами считаются оба', () => {
    const twin = encodeAnswer(answer({ mark: 'ccc' }))
    expect(findAnswers(`${a} ${twin}`).answers.length).toBe(2)
  })

  it('код с опечаткой отбрасывает и сообщает об этом', () => {
    const typo = a.replace('-2-', '-3-')
    expect(findAnswers(typo)).toEqual({ answers: [], broken: 1 })
  })

  it('обычный текст кодом не считает', () => {
    expect(findAnswers('Спасибо за набор! KR-2611 привезли вовремя')).toEqual({ answers: [], broken: 0 })
  })
})

describe('сводка ответов', () => {
  const answers = findAnswers(
    [answer({ mark: '001' }), answer({ mark: '002', useful: [2], missing: [8] }), answer({ mark: '003', campaign: '2026-10', useful: [0], missing: [] })].map(encodeAnswer).join('\n'),
  ).answers

  it('считает по одной акции', () => {
    const sum = tally(answers, '2026-11')
    expect(sum.n).toBe(2)
    expect(sum.useful[2]).toBe(2)
    expect(sum.useful[1]).toBe(1)
    expect(sum.missing[8]).toBe(2)
    expect(sum.who[2]).toBe(2)
  })

  it('без номера акции считает все ответы', () => {
    expect(tally(answers).n).toBe(3)
  })

  it('самое частое идёт первым, нули не показываются', () => {
    const sum = tally(answers, '2026-11')
    expect(top(sum.useful, USEFUL)).toEqual([
      { name: 'Рыбные консервы', count: 2 },
      { name: 'Мясные консервы', count: 1 },
    ])
  })

  it('таблица для фонда открывается в Excel: точка с запятой и кавычки', () => {
    const [head, first] = answersCsv(answers).split('\r\n')
    expect(head).toBe('"Акция";"Кто получил";"Пригодилось";"Не хватило";"Код ответа"')
    expect(first).toContain('"2026-11";"Семья с детьми";"Мясные консервы, Рыбные консервы";"Молочное, Овощи и фрукты"')
  })

  it('из таблицы для фонда ответы читаются обратно', () => {
    expect(findAnswers(answersCsv(answers)).answers).toEqual(answers)
  })

  it('порог показа — не меньше десяти ответов', () => {
    expect(MIN_ANSWERS).toBeGreaterThanOrEqual(10)
  })
})
