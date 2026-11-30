import { activeWays, averageKg, expectedResultDate, nextCheckDate, pastRanges, reminderIcs, resultFor, RESULTS, tonsText, type CampaignResult, type Way } from '../lib/after'
import type { Campaign } from '../lib/data'
import { downloadFile } from '../lib/links'
import { formatDate, formatRange, type Now } from '../lib/time'

export const FUND_NEWS = 'https://выручаем.рф/news'

const siteUrl = () => `${location.origin}${location.pathname}`
const rubText = (rub: number) => `${(rub / 1_000_000).toFixed(1).replace('.', ',')} млн ₽`

/** Одна строка про итог: «почти 120 тонн продуктов на 22,9 млн ₽ из 1 723 магазинов» */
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
        {stillAhead ? (
          <>Фонд публикует итоги через две-три недели после акции — ждём около {formatDate(expected)}.</>
        ) : (
          <>Фонд пока не опубликовал итоги этой акции. Они появятся в новостях фонда и на этой странице.</>
        )}
        {previous && (
          <>
            {' '}
            Для сравнения, итог {previous.adjective} акции: <ResultLine result={previous} />.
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
            Итоги {previous.adjective} акции
          </a>
        )}
      </div>
    </>
  )
}

export function NextCampaign({ campaign, now }: { campaign: Campaign; now: Now }) {
  const check = nextCheckDate(campaign.dates[0])
  const ranges = [...pastRanges(campaign.id), campaign.dates].map(formatRange).join(', ')
  return (
    <>
      <p>
        Последние акции шли с шагом около четырёх недель: {ranges}. Как только фонд опубликует новый список магазинов, он появится на этом сайте.
      </p>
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
      <span className="after__label">{way.id === 'news' ? 'Чтобы не пропустить' : 'Помочь сегодня'}</span>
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
        <p>Волонтёров в магазинах сейчас нет, но помочь можно и между акциями. А ещё — узнать, сколько собрали, и не пропустить следующую.</p>
      </div>

      <div className="why after">
        <article>
          <span className="after__label">Что стало с продуктами</span>
          {result ? (
            <>
              <b>{tonsText(result)}</b>
              <p>
                Итог акции {formatRange(result.dates)}: <ResultLine result={result} />.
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
