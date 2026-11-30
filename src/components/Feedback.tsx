import { useEffect, useMemo, useState } from 'react'
import { MAX_CHOICES, MISSING, USEFUL, WHO, answersCsv, encodeAnswer, findAnswers, tally, top } from '../../scripts/lib/feedback.mjs'
import { plural, type Data } from '../lib/data'
import { downloadFile, share } from '../lib/links'
import { formatRange } from '../lib/time'
import { qrSvg } from './Poster'

type Mode = 'recipient' | 'curator' | 'sticker'
interface Draft {
  who: number
  useful: number[]
  missing: number[]
}
const EMPTY: Draft = { who: 0, useful: [], missing: [] }
const storageKey = (campaign: string) => `korzina-ryadom-feedback-${campaign}`

function readStored(campaign: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(campaign)) ?? '[]')
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

const feedbackUrl = (mode?: Mode) => {
  const url = new URL(location.href)
  url.hash = ''
  url.search = '?view=feedback'
  if (mode && mode !== 'recipient') url.searchParams.set('mode', mode)
  return url.toString()
}

/** Список с крупными кнопками: до трёх отметок */
function Choice({ title, hint, names, value, onChange }: { title: string; hint: string; names: string[]; value: number[]; onChange: (next: number[]) => void }) {
  const toggle = (i: number) => onChange(value.includes(i) ? value.filter((x) => x !== i) : value.length < MAX_CHOICES ? [...value, i] : value)
  return (
    <fieldset className="ask">
      <legend>{title}</legend>
      <p className="ask__hint">{hint}</p>
      <div className="ask__options">
        {names.map((name, i) => (
          <button key={name} type="button" className={`ask__option ${value.includes(i) ? 'ask__option--on' : ''}`} aria-pressed={value.includes(i)} onClick={() => toggle(i)}>
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Три вопроса по одному на экран. Отдаёт готовый ответ, когда человек дошёл до конца. */
function Questions({ onDone, doneLabel }: { onDone: (draft: Draft) => void; doneLabel: string }) {
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const last = step === 2

  return (
    <div className="ask-flow">
      <p className="ask__progress">Вопрос {step + 1} из 3</p>
      {step === 0 && (
        <Choice title="Что из набора пригодилось больше всего?" hint="Можно отметить до трёх. Если трудно сказать — пропустите." names={USEFUL} value={draft.useful} onChange={(useful) => setDraft({ ...draft, useful })} />
      )}
      {step === 1 && (
        <Choice title="Чего в наборе не хватило?" hint="Можно отметить до трёх. Если всего хватило — пропустите." names={MISSING} value={draft.missing} onChange={(missing) => setDraft({ ...draft, missing })} />
      )}
      {step === 2 && (
        <fieldset className="ask">
          <legend>Для кого был набор?</legend>
          <p className="ask__hint">Отвечать необязательно.</p>
          <div className="ask__options">
            {WHO.slice(1).map((name, i) => (
              <button key={name} type="button" className={`ask__option ${draft.who === i + 1 ? 'ask__option--on' : ''}`} aria-pressed={draft.who === i + 1} onClick={() => setDraft({ ...draft, who: draft.who === i + 1 ? 0 : i + 1 })}>
                {name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="ask__nav">
        {step > 0 && (
          <button type="button" className="button" onClick={() => setStep(step - 1)}>
            Назад
          </button>
        )}
        <button
          type="button"
          className="button button--primary"
          onClick={() => {
            if (!last) return setStep(step + 1)
            onDone(draft)
            setDraft(EMPTY)
            setStep(0)
          }}
        >
          {last ? doneLabel : 'Дальше'}
        </button>
      </div>
    </div>
  )
}

function TopList({ title, counts, names, n }: { title: string; counts: number[]; names: string[]; n: number }) {
  const items = top(counts, names, 5)
  return (
    <div className="tally__block">
      <h3>{title}</h3>
      {items.length ? (
        <ul className="bars">
          {items.map((item) => (
            <li key={item.name}>
              <span>{item.name}</span>
              <i style={{ width: `${Math.max(6, Math.round((item.count / n) * 100))}%` }} />
              <b>{item.count}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Пока никто ничего не отметил.</p>
      )}
    </div>
  )
}

/**
 * Отзыв получателя о наборе. Три режима:
 * — получатель: наводит камеру на наклейку, отвечает и показывает или отправляет код сотруднику;
 * — куратор: собирает ответы на выдаче на своём телефоне, вставляет коды из чата, выгружает таблицу фонду;
 * — наклейка: лист с QR-кодом, который кладут в набор.
 */
export function Feedback({ data, mode }: { data: Data; mode: Mode }) {
  const { campaign } = data
  const [started, setStarted] = useState(false)
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState<string[]>(() => (mode === 'curator' ? readStored(campaign.id) : []))
  const [paste, setPaste] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (mode !== 'curator') return
    try {
      localStorage.setItem(storageKey(campaign.id), JSON.stringify(codes))
    } catch {
      // память телефона недоступна — ответы останутся до закрытия страницы
    }
  }, [codes, campaign.id, mode])

  const answers = useMemo(() => findAnswers(codes.join(' ')).answers, [codes])
  const sum = useMemo(() => tally(answers), [answers])
  const flash = (text: string) => {
    setNote(text)
    setTimeout(() => setNote(''), 3500)
  }
  const encode = (draft: Draft) => encodeAnswer({ campaign: campaign.id, ...draft })

  if (mode === 'sticker') {
    const url = feedbackUrl()
    return (
      <div className="poster-page">
        <div className="poster-tools">
          <a className="button button--small" href={feedbackUrl('curator')}>
            ← К сбору ответов
          </a>
          <button type="button" className="button button--small button--primary" onClick={() => window.print()}>
            Напечатать
          </button>
          <span className="hint">Лист A4. Его кладут в набор или вешают на пункте выдачи. Черновик: текст нужно согласовать с фондом.</span>
        </div>
        <article className="poster">
          <p className="poster__eyebrow">Продуктовый набор · акция «{campaign.title}»</p>
          <h1>Что из набора пригодилось? Расскажите за одну минуту</h1>
          <ol className="poster__steps">
            <li>
              <b>1</b>
              <span>Наведите камеру телефона на код</span>
            </li>
            <li>
              <b>2</b>
              <span>Отметьте, что пригодилось и чего не хватило</span>
            </li>
            <li>
              <b>3</b>
              <span>Покажите экран сотруднику или отправьте ему код</span>
            </li>
          </ol>
          <div className="poster__bottom">
            <div>
              <h2>Это анонимно</h2>
              <p className="poster__one">Имя и телефон не нужны. Ответ не влияет на то, получите ли вы помощь в следующий раз.</p>
            </div>
            <div className="poster__qr">
              <div dangerouslySetInnerHTML={{ __html: qrSvg(url) }} />
              <p>Три вопроса, без регистрации</p>
            </div>
          </div>
          <p className="poster__fine">Ответы помогают подсказать покупателям, какие продукты нужнее. Неофициальный материал проекта «Корзина рядом».</p>
        </article>
      </div>
    )
  }

  if (mode === 'curator') {
    function addPasted() {
      const found = findAnswers(paste)
      const fresh = found.answers.map((a) => a.code).filter((c) => !codes.includes(c))
      setCodes([...codes, ...fresh])
      setPaste('')
      flash(
        fresh.length || found.broken
          ? `Добавлено: ${fresh.length}.${found.answers.length - fresh.length ? ` Уже были: ${found.answers.length - fresh.length}.` : ''}${found.broken ? ` С ошибкой в коде: ${found.broken}.` : ''}`
          : 'Кодов в тексте не нашлось',
      )
    }

    return (
      <div className="check-page feedback">
        <a className="button button--small" href={location.pathname}>
          ← На сайт
        </a>
        <div className="thanks__head">
          <p className="hero__eyebrow">Для сотрудника НКО · акция {formatRange(campaign.dates)}</p>
          <h1>Сбор ответов на выдаче наборов</h1>
          <p className="thanks__where">
            Спросите получателя и отметьте ответы — или вставьте коды, которые люди прислали сами. Всё хранится только в этом телефоне, пока вы не выгрузите таблицу фонду.
          </p>
        </div>

        <div className="feedback__grid">
          <section className="feedback__panel">
            <h2>Новый ответ</h2>
            <p className="hint">Участие добровольное. Имя и телефон не спрашиваем: ответ не должен влиять на помощь.</p>
            <Questions
              doneLabel="Записать ответ"
              onDone={(draft) => {
                setCodes([...codes, encode(draft)])
                flash('Ответ записан')
              }}
            />
          </section>

          <section className="feedback__panel">
            <h2>
              Собрано: {sum.n} {plural(sum.n, ['ответ', 'ответа', 'ответов'])}
            </h2>
            {sum.n > 0 && (
              <>
                <TopList title="Пригодилось больше всего" counts={sum.useful} names={USEFUL} n={sum.n} />
                <TopList title="Не хватило" counts={sum.missing} names={MISSING} n={sum.n} />
              </>
            )}
            <label className="feedback__paste">
              <span>Коды из чата или с экранов получателей</span>
              <textarea value={paste} rows={3} placeholder="Вставьте переписку целиком — коды найдутся сами" onChange={(e) => setPaste(e.target.value)} />
            </label>
            <div className="tool__actions">
              <button type="button" className="button button--small" onClick={addPasted} disabled={!paste.trim()}>
                Добавить коды
              </button>
              <button
                type="button"
                className="button button--small button--primary"
                disabled={!sum.n}
                onClick={() => downloadFile(`korzina-dobroty-otzyvy-${campaign.id}.csv`, `﻿${answersCsv(answers)}`, 'text/csv;charset=utf-8')}
              >
                Скачать таблицу для фонда
              </button>
              <a className="button button--small" href={feedbackUrl('sticker')}>
                Лист с QR-кодом в набор
              </a>
            </div>
            {sum.n > 0 && (
              <button
                type="button"
                className="feedback__clear"
                onClick={() => {
                  if (confirm(`Удалить все ${sum.n} ответов с этого телефона? Если таблица ещё не выгружена, они пропадут.`)) setCodes([])
                }}
              >
                Очистить после выгрузки
              </button>
            )}
            {note && (
              <p className="card__note" role="status">
                {note}
              </p>
            )}
          </section>
        </div>
      </div>
    )
  }

  // получатель
  return (
    <div className="check-page feedback feedback--recipient">
      <div className="thanks__head">
        <p className="hero__eyebrow">Продуктовый набор · акция «{campaign.title}»</p>
        {!code && <h1>Что из набора пригодилось?</h1>}
      </div>

      {!started && !code && (
        <section className="feedback__panel">
          <p className="feedback__lead">
            Три коротких вопроса. Ответы помогут подсказать покупателям, какие продукты нужнее, — чтобы в следующий раз в наборе было больше полезного именно вам.
          </p>
          <ul className="about__list">
            <li>
              <b>Анонимно.</b> Имя, телефон и адрес не нужны.
            </li>
            <li>
              <b>Ни на что не влияет.</b> Помощь вы получите в любом случае, что бы ни ответили.
            </li>
            <li>
              <b>Можно не отвечать.</b> Любой вопрос можно пропустить.
            </li>
          </ul>
          <button type="button" className="button button--primary button--wide" onClick={() => setStarted(true)}>
            Начать
          </button>
        </section>
      )}

      {started && !code && (
        <section className="feedback__panel">
          <Questions doneLabel="Готово" onDone={(draft) => setCode(encode(draft))} />
        </section>
      )}

      {code && (
        <section className="feedback__panel feedback__done">
          <h1>Спасибо!</h1>
          <p className="feedback__lead">Покажите этот экран сотруднику, который выдал набор, или отправьте ему код.</p>
          <p className="feedback__code" aria-label="Код ответа">
            {code}
          </p>
          <div className="tool__actions">
            <button
              type="button"
              className="button button--primary"
              onClick={async () => {
                const result = await share('Отзыв о наборе', `Мой ответ о продуктовом наборе: ${code}`, feedbackUrl('curator'))
                flash(result === 'copied' ? 'Код скопирован — вставьте его в сообщение' : result === 'failed' ? 'Не получилось. Просто покажите экран сотруднику.' : '')
              }}
            >
              Отправить код
            </button>
          </div>
          {note && (
            <p className="card__note" role="status">
              {note}
            </p>
          )}
          <p className="poster__fine">В коде нет ничего о вас: только отмеченные продукты.</p>
        </section>
      )}
    </div>
  )
}
