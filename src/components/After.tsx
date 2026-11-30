import { activeWays, averageKg, expectedResultDate, nextCheckDate, reminderIcs, resultFor, RESULTS, tonsText, type CampaignResult, type Way } from '../lib/after'
import type { Campaign } from '../lib/data'
import { downloadFile } from '../lib/links'
import { formatDate, formatRange, type Now } from '../lib/time'

export const FUND_NEWS = 'https://выручаем.рф/news'

const siteUrl = () => `${location.origin}${location.pathname}`
const rubText = (rub: number) => `${(rub / 1_000_000).toFixed(1).replace('.', ',')} млн ₽`

/** Коротко, для покупателя: «почти 120 тонн — около 70 кг с каждого магазина» */
export function ShortResult({ result }: { result: CampaignResult }) {
  const kg = averageKg(result)
  return (
    <>
      {tonsText(result)}
      {kg ? <> — около {kg} кг с каждого магазина</> : null}
    </>
  )
}

/** Полная строка про итог: «почти 120 тонн продуктов на 22,9 млн ₽ из 1 723 магазинов» */
export function ResultLine({ result }: { result: CampaignResult }) {
  const kg = averageKg(result)
  return (
    <>
      {tonsText(result)} продуктов на {rubText(result.rub)}
      {result.stores ? <> из {result.stores.toLocaleString('ru')} магазинов</> : null}
      {kg ? <> — в среднем около {kg} кг с магазина</> : null}
    </>
  )
}

export function remindResult(campaign: Campaign, storeId?: string) {
  const date = expectedResultDate(campaign.dates[campaign.dates.length - 1])
  const url = storeId ? `${siteUrl()}?view=thanks&store=${storeId}` : `${siteUrl()}#now`
  const text = `Фонд «Выручаем» обычно публикует итоги через две-три недели после акции.\nПосмотреть: ${url}\nНовости фонда: ${FUND_NEWS}`
  downloadFile(
    `korzina-dobroty-itogi-${campaign.id}.ics`,
    reminderIcs(`result-${campaign.id}-${storeId ?? 'all'}`, date, `Итоги акции «${campaign.title}»: сколько собрали`, text, campaign.generatedAt),
    'text/calendar;charset=utf-8',
  )
}

export function remindNext(campaign: Campaign) {
  const date = nextCheckDate(campaign.dates[0])
  const text = `«${campaign.title}» проходит примерно раз в месяц. Проверьте, объявлена ли дата и участвует ли магазин рядом:\n${siteUrl()}\nНовости фонда: ${FUND_NEWS}`
  downloadFile(
    'korzina-dobroty-sleduyushchaya.ics',
    reminderIcs(`next-${campaign.id}`, date, `Скоро «${campaign.title}»: проверить дату и магазин`, text, campaign.generatedAt),
    'text/calendar;charset=utf-8',
  )
}

/** Карточка «итоги ещё не опубликованы»: когда ждать и с чем сравнить */
export function WaitingResult({ campaign, now, storeId }: { campaign: Campaign; now: Now; storeId?: string }) {
  const expected = expectedResultDate(campaign.dates[campaign.dates.length - 1])
  const previous = RESULTS.find((r) => r.id !== campaign.id)
  const stillAhead = now.date <= expected
  return (
    <>
      <p>
        {stillAhead ? <>Фонд подведёт итоги примерно {formatDate(expected)}.</> : <>Фонд ещё не подвёл итоги. Они появятся здесь и в новостях фонда.</>}
        {previous && (
          <>
            {' '}
            В прошлый раз собрали <ShortResult result={previous} />.
          </>
        )}
      </p>
      <div className="after__actions">
        {stillAhead && (
          <button type="button" className="button button--small" onClick={() => remindResult(campaign, storeId)}>
            Напомнить {formatDate(expected)}
          </button>
        )}
        {previous && (
          <a href={previous.url} target="_blank" rel="noreferrer">
            Итоги прошлой акции
          </a>
        )}
      </div>
    </>
  )
}

export function NextCampaign({ campaign, now }: { campaign: Campaign; now: Now }) {
  const check = nextCheckDate(campaign.dates[0])
  return (
    <>
      <p>Акция проходит примерно раз в четыре недели. Новый список магазинов появится здесь, как только фонд его опубликует.</p>
      <div className="after__actions">
        {now.date < check && (
          <button type="button" className="button button--small" onClick={() => remindNext(campaign)}>
            Напомнить {formatDate(check)}
          </button>
        )}
        <a href={FUND_NEWS} target="_blank" rel="noreferrer">
          Новости фонда
        </a>
      </div>
    </>
  )
}

export function WayCard({ way }: { way: Way }) {
  return (
    <article>
      <span className="after__label">Помочь сегодня</span>
      <b>{way.title}</b>
      <p>{way.text}</p>
      <a href={way.url} target="_blank" rel="noreferrer">
        {way.link}
      </a>
    </article>
  )
}

/** Главная между акциями: что стало с продуктами, когда следующая и как помочь уже сегодня */
export function After({ campaign, now }: { campaign: Campaign; now: Now }) {
  const result = resultFor(campaign.id)

  return (
    <section className="section" id="now">
      <div className="section__head">
        <h2>Акция прошла. Что дальше</h2>
        <p>Волонтёров в магазинах сейчас нет. Но помочь можно и сегодня.</p>
      </div>

      <div className="why after">
        <article>
          <span className="after__label">Что стало с продуктами</span>
          {result ? (
            <>
              <b>{tonsText(result)}</b>
              <p>
                Столько собрали {formatRange(result.dates)}: <ResultLine result={result} />.
              </p>
              <a href={result.url} target="_blank" rel="noreferrer">
                Итоги на сайте фонда
              </a>
            </>
          ) : (
            <>
              <b>Итоги считают</b>
              <WaitingResult campaign={campaign} now={now} />
            </>
          )}
        </article>

        <article>
          <span className="after__label">Следующая акция</span>
          <b>Примерно раз в месяц</b>
          <NextCampaign campaign={campaign} now={now} />
        </article>

        {activeWays(now.date).map((way) => (
          <WayCard key={way.id} way={way} />
        ))}
      </div>
    </section>
  )
}
