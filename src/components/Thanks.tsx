import { activeWays, EXAMPLE_FEEDBACK, feedbackFor, feedbackView, storeOutcome, tonsText } from '../lib/after'
import { CHAIN_NAME, plural, type Data, type Store } from '../lib/data'
import { formatRange, type Now, type Phase } from '../lib/time'
import { NextCampaign, ResultLine, WaitingResult, WayCard } from './After'

/** Условная цифра для режима «пример»: около среднего сбора одного магазина в октябре 2026 года */
const EXAMPLE_KG = 73

interface Props {
  data: Data
  store: Store | null
  now: Now
  phase: Phase
  /** показать, как страница выглядит, когда фонд загрузил итоги по магазинам */
  example: boolean
}

/**
 * Страница «после пожертвования». На неё ведёт QR-код с листовки волонтёра:
 * человек отдал продукты и хочет знать, что с ними стало и когда прийти снова.
 */
export function Thanks({ data, store, now, phase, example }: Props) {
  const { campaign } = data
  const city = store ? data.cities[store.c] : null
  const last = campaign.dates[campaign.dates.length - 1]
  const outcome = example && store ? ({ kind: 'exact', kg: EXAMPLE_KG, result: undefined } as const) : storeOutcome(campaign.id, store?.id ?? '', last)
  const said = example ? feedbackView(EXAMPLE_FEEDBACK) : feedbackFor(campaign.id)
  const home = store ? `${location.pathname}?store=${store.id}` : location.pathname
  const here = `${location.pathname}?view=thanks${store ? `&store=${store.id}` : ''}`

  return (
    <div className="check-page thanks">
      <a className="button button--small" href={home}>
        ← На сайт
      </a>

      <div className="thanks__head">
        <p className="hero__eyebrow">
          Акция «{campaign.title}» · {formatRange(campaign.dates)}
        </p>
        <h1>Спасибо! Вот что будет с вашими продуктами</h1>
        {store && city ? (
          <p className="thanks__where">
            <b>{CHAIN_NAME[store.ch]}</b> · {city.name}, {store.a}
          </p>
        ) : (
          <p className="thanks__where">Вы помогли в одном из {campaign.stats.total.toLocaleString('ru')} магазинов акции.</p>
        )}
      </div>

      {example && (
        <div className="banner banner--demo">
          <p>
            <b>Пример.</b> Так страница будет выглядеть, когда фонд поделится итогами по магазинам, а кураторы соберут отзывы получателей. Все цифры условные.
          </p>
          <a className="button button--small" href={here}>
            Показать как есть
          </a>
        </div>
      )}

      <ol className="steps">
        <li>
          <b>Волонтёры считают собранное</b>
          <span>После смены они записывают, сколько продуктов передали покупатели, и упаковывают их в коробки.</span>
        </li>
        <li>
          <b>Продукты забирает местная организация</b>
          <span>Фонд «Выручаем» передаёт собранное через благотворительные организации того же региона — помощь остаётся рядом с вами.</span>
        </li>
        <li>
          <b>Наборы получают люди</b>
          <span>Одинокие пожилые люди, многодетные семьи и семьи в трудной ситуации. Сэкономленные на продуктах деньги они тратят на лекарства и коммунальные счета.</span>
        </li>
      </ol>

      <div className="why after thanks__cards">
        <article>
          <span className="after__label">Сколько собрали</span>
          {outcome.kind === 'exact' && (
            <>
              <b>{outcome.kg.toLocaleString('ru')} кг</b>
              <p>
                Столько продуктов покупатели передали волонтёрам в этом магазине.
                {outcome.result && (
                  <>
                    {' '}
                    Вся акция: <ResultLine result={outcome.result} />.
                  </>
                )}
              </p>
            </>
          )}
          {outcome.kind === 'average' && (
            <>
              <b>Около {outcome.kg} кг</b>
              <p>
                В среднем на один магазин. Вся акция: <ResultLine result={outcome.result} />. По отдельным магазинам фонд итоги не публикует, поэтому цифра средняя.
              </p>
              <a href={outcome.result.url} target="_blank" rel="noreferrer">
                Итоги на сайте фонда
              </a>
            </>
          )}
          {outcome.kind === 'total' && (
            <>
              <b>{tonsText(outcome.result)}</b>
              <p>
                Итог всей акции: <ResultLine result={outcome.result} />.
              </p>
              <a href={outcome.result.url} target="_blank" rel="noreferrer">
                Итоги на сайте фонда
              </a>
            </>
          )}
          {outcome.kind === 'waiting' && (
            <>
              <b>{phase === 'after' ? 'Итоги считают' : 'Сбор ещё идёт'}</b>
              <WaitingResult campaign={campaign} now={now} storeId={store?.id} />
            </>
          )}
        </article>

        {said && (
          <article>
            <span className="after__label">Что говорят получатели</span>
            <b>{said.useful[0]?.name ?? 'Ответы собраны'}</b>
            <p>
              Это пригодилось чаще всего. Ответили {said.n} {plural(said.n, ['человек', 'человека', 'человек'])}, анонимно.
              {said.useful.length > 1 && <> Ещё называли: {said.useful.slice(1).map((x) => x.name.toLowerCase()).join(', ')}.</>}
              {said.missing.length > 0 && <> Не хватало: {said.missing.map((x) => x.name.toLowerCase()).join(', ')}.</>}
            </p>
            <a href={`${location.pathname}#buy`}>Собрать набор к следующей акции</a>
          </article>
        )}

        <article>
          <span className="after__label">Прийти ещё раз</span>
          <b>Примерно раз в месяц</b>
          <NextCampaign campaign={campaign} now={now} />
        </article>

        {activeWays(now.date)
          .filter((way) => way.id !== 'news')
          .map((way) => (
            <WayCard key={way.id} way={way} />
          ))}
      </div>

      {!example && store && outcome.kind !== 'exact' && (
        <p className="hint">
          Фонду: если поделиться итогами по магазинам и собрать отзывы получателей, здесь появятся точная цифра и то, что пригодилось людям.{' '}
          <a href={`${here}&example=1`}>Посмотреть пример</a> · <a href="?view=about#after">как это подключить</a>
        </p>
      )}

      <p className="poster__fine">Неофициальный проект «Корзина рядом». Итоги — из новостей фонда «Выручаем».</p>
    </div>
  )
}
