import { useState } from 'react'
import type { Campaign } from '../lib/data'

const REPO = 'https://github.com/2lotrouble/korzina-ryadom'

function embedCode(): string {
  const url = new URL(location.href)
  url.hash = ''
  url.search = '?view=embed'
  return `<iframe src="${url}" width="100%" height="760" style="border:0;border-radius:24px" loading="lazy" title="Магазины акции «Корзина доброты»"></iframe>`
}

/** Готовые инструменты для фонда и партнёрских НКО: всё открывается по ссылке, ничего ставить не нужно */
export function ForFund({ campaign, sampleStore, sampleCity }: { campaign: Campaign; sampleStore: string; sampleCity: string }) {
  const [copied, setCopied] = useState(false)
  const code = embedCode()

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // код виден на странице — его можно выделить вручную
    }
  }

  return (
    <>
      <div className="tools">
        <div className="tool">
          <h3>Карта для сайта фонда</h3>
          <p>Одна строка кода — и в новости об акции вместо ссылки на таблицу появляется поиск магазина. Цвета и кнопки уже как на сайте фонда.</p>
          <pre>
            <code>{code}</code>
          </pre>
          <div className="tool__actions">
            <button type="button" className="button button--small button--primary" onClick={copy}>
              {copied ? 'Скопировано' : 'Скопировать код'}
            </button>
            <a className="button button--small" href="?view=embed" target="_blank" rel="noreferrer">
              Посмотреть
            </a>
          </div>
        </div>
        <div className="tool">
          <h3>Листовки с QR-кодом</h3>
          <p>На дверь магазина — с адресом и часами. Для волонтёра — «Спасибо»: покупатель узнаёт, что стало с продуктами. У каждого магазина свои.</p>
          <div className="tool__actions">
            <a className="button button--small" href={`?view=poster&store=${sampleStore}`}>
              На дверь
            </a>
            <a className="button button--small" href={`?view=poster&store=${sampleStore}&kind=thanks`}>
              «Спасибо»
            </a>
          </div>
        </div>
        <div className="tool">
          <h3>Пост для города</h3>
          <p>Ссылка на магазины своего города и готовый текст объявления с адресами и временем — кнопки над списком магазинов.</p>
          <div className="tool__actions">
            <a className="button button--small" href={`?city=${sampleCity}`}>
              Пример: {sampleCity}
            </a>
          </div>
        </div>
        <div className="tool">
          <h3>Маршрут вывоза</h3>
          <p>Координатор отмечает свои магазины и получает порядок объезда, примерный вес и ссылку для навигатора.</p>
          <div className="tool__actions">
            <a className="button button--small" href={`?view=route&city=${sampleCity}`}>
              Пример: {sampleCity}
            </a>
          </div>
        </div>
        <div className="tool">
          <h3>Отзывы получателей</h3>
          <p>Три вопроса о наборе. Куратор собирает ответы на своём телефоне и выгружает таблицу фонду.</p>
          <div className="tool__actions">
            <a className="button button--small" href="?view=feedback&mode=curator">
              Сбор ответов
            </a>
            <a className="button button--small" href="?view=feedback&mode=sticker">
              Лист в набор
            </a>
          </div>
        </div>
        <div className="tool">
          <h3>Проверка таблицы</h3>
          <p>Загрузите таблицу следующей акции и посмотрите, как покупатели увидят каждую строку. Файл не покидает браузер.</p>
          <div className="tool__actions">
            <a className="button button--small" href="?view=check">
              Проверить
            </a>
            <a className="button button--small" href="?view=points">
              Точки на карте
            </a>
          </div>
        </div>
      </div>

      <p className="section__links">
        <a href={REPO} target="_blank" rel="noreferrer">
          Исходный код на GitHub
        </a>
        <a href={campaign.sourceUrl} target="_blank" rel="noreferrer">
          Таблица фонда, из которой взяты данные
        </a>
        <a href={`${import.meta.env.BASE_URL}data/campaign.json`} target="_blank" rel="noreferrer">
          Готовые данные с координатами (JSON)
        </a>
      </p>
    </>
  )
}
