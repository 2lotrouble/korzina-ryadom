import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import { expectedKg } from '../lib/after'
import { CHAIN_NAME, distanceKm, hasPoint, norm, plural, type Data, type LatLon, type Store } from '../lib/data'
import { kmText, planRoute, ROAD_FACTOR, routeText, vehicleHint, yandexLinks } from '../lib/route'
import { addBaseLayer } from '../lib/tiles'
import { formatDate, formatRange, weekdayShort } from '../lib/time'

type Picking = 'start' | 'extra' | null
interface Extra extends LatLon {
  label: string
}
interface Stop extends LatLon {
  key: string
  title: string
  note: string
  kg: number
  approximate: boolean
}

const LETTERS = 'АБВГДЕЖЗИКЛМНОПРСТ'
/** В большом городе одна НКО забирает продукты не из всех магазинов: для примера отмечаем несколько у центра */
const SAMPLE_FROM = 12
const SAMPLE_SIZE = 6

function pin(text: string, kind: 'stop' | 'start' | 'extra'): L.DivIcon {
  return L.divIcon({ className: '', html: `<span class="route-pin route-pin--${kind}">${text}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] })
}

/** Когда волонтёры заканчивают в магазине: в выбранный день или в последний день акции */
function closing(store: Store, day: string | null): { date: string; to: string | null } | null {
  const slots = day ? store.sl.filter((slot) => slot[0] === day) : store.sl
  const last = slots[slots.length - 1]
  return last ? { date: last[0], to: last[2] } : null
}

/**
 * Маршрут вывоза для координатора НКО: в каком порядке объехать свои магазины после акции,
 * сколько примерно килограммов забирать и какая нужна машина. Только открытые данные — адреса магазинов.
 * Точки без адреса (например, куда отвезти набор) ставятся касанием по карте и нигде не сохраняются.
 */
export function Route({ data }: { data: Data }) {
  const { campaign, cities, stores } = data
  const sortedCities = useMemo(() => cities.map((city, index) => ({ city, index })).sort((a, b) => a.city.name.localeCompare(b.city.name, 'ru')), [cities])
  const initialCity = useMemo(() => {
    const wanted = new URLSearchParams(location.search).get('city')
    const found = wanted ? sortedCities.filter((x) => norm(x.city.name) === norm(wanted)).sort((a, b) => b.city.n - a.city.n)[0] : undefined
    return found?.index ?? null
  }, [sortedCities])

  /** какие магазины города не входят в маршрут с самого начала */
  const initialOff = (index: number | null): Set<string> => {
    if (index === null) return new Set()
    const center = cities[index]
    const inCity = stores.filter((s) => s.c === index && hasPoint(s)) as (Store & LatLon)[]
    if (inCity.length <= SAMPLE_FROM || center.lat === null || center.lon === null) return new Set()
    const middle = { lat: center.lat, lon: center.lon }
    const near = new Set([...inCity].sort((a, b) => distanceKm(middle, a) - distanceKm(middle, b)).slice(0, SAMPLE_SIZE).map((s) => s.id))
    return new Set(inCity.filter((s) => !near.has(s.id)).map((s) => s.id))
  }

  const [cityIndex, setCityIndex] = useState<number | null>(initialCity)
  const [day, setDay] = useState<string | null>(null)
  const [off, setOff] = useState<Set<string>>(() => initialOff(initialCity))
  /** отметки ещё те, что поставил сайт для примера */
  const [sample, setSample] = useState(() => initialOff(initialCity).size > 0)
  const [start, setStart] = useState<LatLon | null>(null)
  const [extras, setExtras] = useState<Extra[]>([])
  const [roundTrip, setRoundTrip] = useState(true)
  const [picking, setPicking] = useState<Picking>(null)
  const [note, setNote] = useState('')

  const city = cityIndex !== null ? cities[cityIndex] : null
  const cityStores = useMemo(() => (cityIndex === null ? [] : stores.filter((s) => s.c === cityIndex && closing(s, day))), [stores, cityIndex, day])
  const onMap = useMemo(() => cityStores.filter(hasPoint), [cityStores])
  const offMap = useMemo(() => cityStores.filter((s) => !hasPoint(s)), [cityStores])
  const chosen = useMemo(() => onMap.filter((s) => !off.has(s.id)), [onMap, off])
  /** пока склад не указан, считаем от центра города: так сразу виден порядок объезда */
  const origin: LatLon | null = useMemo(
    () => start ?? (city && city.lat !== null && city.lon !== null ? { lat: city.lat, lon: city.lon } : onMap[0] ? { lat: onMap[0].lat, lon: onMap[0].lon } : null),
    [start, city, onMap],
  )

  const stops: Stop[] = useMemo(
    () => [
      ...chosen.map((store) => {
        const end = closing(store, day)
        const expected = expectedKg(campaign.id, store.id)
        return {
          key: store.id,
          lat: store.lat,
          lon: store.lon,
          title: `${CHAIN_NAME[store.ch]}, ${store.a}`,
          note: end?.to ? `после ${end.to}${day ? '' : `, ${formatDate(end.date)}`}` : end ? `${formatDate(end.date)}, время уточняется` : '',
          kg: expected?.kg ?? 0,
          approximate: store.pr === 'c',
        }
      }),
      ...extras.map((extra, i) => ({ key: `extra-${i}`, lat: extra.lat, lon: extra.lon, title: extra.label, note: 'точка без адреса', kg: 0, approximate: false })),
    ],
    [chosen, extras, day, campaign.id],
  )

  const plan = useMemo(() => (origin && stops.length ? planRoute(origin, stops, roundTrip) : null), [origin, stops, roundTrip])
  const ordered = useMemo(() => (plan ? plan.order.map((i) => stops[i]) : []), [plan, stops])
  const totalKg = Math.round(ordered.reduce((sum, stop) => sum + stop.kg, 0))
  const exactKg = chosen.length > 0 && chosen.every((s) => expectedKg(campaign.id, s.id)?.exact)
  const links = origin && plan ? yandexLinks([origin, ...ordered, ...(roundTrip ? [origin] : [])]) : []
  const startLabel = start ? 'склад (точка на карте)' : `центр города${city ? ` ${city.name}` : ''} — укажите склад на карте`
  const summary = plan
    ? `Всего: ${ordered.length} ${plural(ordered.length, ['остановка', 'остановки', 'остановок'])}, около ${kmText(plan.roadKm)}${totalKg ? `, примерно ${totalKg.toLocaleString('ru')} кг` : ''}.`
    : ''

  // карта
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const pickingRef = useRef<Picking>(null)
  pickingRef.current = picking

  const hasCity = cityIndex !== null
  useEffect(() => {
    // карта появляется на странице вместе с выбранным городом
    if (!hasCity || !element.current || map.current) return
    const m = L.map(element.current).setView([55.75, 37.62], 5)
    addBaseLayer(m)
    layer.current = L.layerGroup().addTo(m)
    m.on('click', (event: L.LeafletMouseEvent) => {
      const point = { lat: event.latlng.lat, lon: event.latlng.lng }
      if (pickingRef.current === 'start') {
        setStart(point)
        setPicking(null)
      } else if (pickingRef.current === 'extra') {
        setExtras((list) => (list.length < LETTERS.length ? [...list, { ...point, label: `Точка ${LETTERS[list.length]}` }] : list))
      }
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
      layer.current = null
    }
  }, [hasCity])

  useEffect(() => {
    const group = layer.current
    if (!group) return
    group.clearLayers()
    if (origin && ordered.length) {
      const path = [origin, ...ordered, ...(roundTrip ? [origin] : [])].map((p) => [p.lat, p.lon] as [number, number])
      L.polyline(path, { color: '#1f8a4c', weight: 3, opacity: 0.75, dashArray: '2 7' }).addTo(group)
    }
    for (const store of onMap) {
      if (off.has(store.id)) L.circleMarker([store.lat, store.lon], { radius: 6, color: '#fff', weight: 1.5, fillColor: '#9aa39d', fillOpacity: 0.8 }).bindTooltip(`${store.a} — не в маршруте`).addTo(group)
    }
    ordered.forEach((stop, i) => {
      L.marker([stop.lat, stop.lon], { icon: pin(String(i + 1), stop.key.startsWith('extra-') ? 'extra' : 'stop') })
        .bindTooltip(`${i + 1}. ${stop.title}`)
        .addTo(group)
    })
    if (origin) L.marker([origin.lat, origin.lon], { icon: pin('С', 'start'), zIndexOffset: 500 }).bindTooltip(start ? 'Склад' : 'Центр города — укажите склад').addTo(group)
  }, [origin, ordered, onMap, off, roundTrip, start])

  // при смене города карта переезжает к его магазинам
  useEffect(() => {
    const points = onMap.map((s) => [s.lat, s.lon] as [number, number])
    if (map.current && points.length) map.current.fitBounds(L.latLngBounds(points).pad(0.15), { maxZoom: 14 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityIndex, day])

  function chooseCity(index: number | null) {
    const nextOff = initialOff(index)
    setCityIndex(index)
    setOff(nextOff)
    setSample(nextOff.size > 0)
    setStart(null)
    setExtras([])
    setPicking(null)
  }

  const toggle = (id: string) => {
    setSample(false)
    setOff((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  async function copy() {
    if (!plan || !city) return
    const text = routeText(
      `Вывоз продуктов «${campaign.title}», ${city.name}`,
      startLabel,
      ordered.map((stop) => ({ title: stop.title, note: stop.note })),
      `${summary}${links.length ? `\nНавигатор: ${links.join('\n')}` : ''}`,
      roundTrip,
    )
    try {
      await navigator.clipboard.writeText(text)
      setNote('Маршрут скопирован — отправьте его водителю')
    } catch {
      setNote('Не получилось скопировать')
    }
    setTimeout(() => setNote(''), 3000)
  }

  return (
    <div className="check-page route-page">
      <a className="button button--small route__back" href={location.pathname}>
        ← На сайт
      </a>

      <div className="thanks__head">
        <p className="hero__eyebrow">Для координатора НКО · акция {formatRange(campaign.dates)}</p>
        <h1>Маршрут вывоза продуктов из магазинов</h1>
        <p className="thanks__where route__intro">
          Выберите город и свои магазины — сайт подскажет порядок объезда, примерный вес и машину. Используются только адреса магазинов из таблицы фонда.
        </p>
      </div>

      <div className="route__controls">
        <label>
          <span>Город</span>
          <select value={cityIndex ?? ''} onChange={(e) => chooseCity(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">Выберите город</option>
            {sortedCities.map(({ city: c, index }) => (
              <option key={index} value={index}>
                {c.name} — {c.n}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Когда забираем</span>
          <select value={day ?? ''} onChange={(e) => setDay(e.target.value || null)}>
            <option value="">После последнего дня в каждом магазине</option>
            {campaign.dates.map((date) => (
              <option key={date} value={date}>
                Вечером {weekdayShort(date)}, {formatDate(date)}
              </option>
            ))}
          </select>
        </label>
        <label className="route__check">
          <input type="checkbox" checked={roundTrip} onChange={(e) => setRoundTrip(e.target.checked)} />
          <span>Вернуться на склад</span>
        </label>
      </div>

      {!city && <p className="hint">Начните с города: в списке все {cities.length} городов и посёлков акции.</p>}

      {city && (
        <div className="route__body">
          <div className="route__side">
            <section className="feedback__panel route__stores">
              <h2>
                Магазины: {chosen.length} из {onMap.length}
              </h2>
              <div className="tool__actions">
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => {
                    setOff(new Set())
                    setSample(false)
                  }}
                >
                  Все
                </button>
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => {
                    setOff(new Set(onMap.map((s) => s.id)))
                    setSample(false)
                  }}
                >
                  Ни одного
                </button>
              </div>
              {sample && (
                <p className="hint">
                  В городе {onMap.length} {plural(onMap.length, ['магазин', 'магазина', 'магазинов'])} акции. Для примера отмечены {SAMPLE_SIZE} ближайших к центру — отметьте те, из
                  которых забираете вы.
                </p>
              )}
              <ul className="route__list">
                {onMap.map((store) => (
                  <li key={store.id}>
                    <label>
                      <input type="checkbox" checked={!off.has(store.id)} onChange={() => toggle(store.id)} />
                      <span>
                        <b>{CHAIN_NAME[store.ch]}</b> {store.a}
                        {store.pr === 'c' && <em> · место примерное</em>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {offMap.length > 0 && (
                <p className="hint hint--warn">
                  Нет на карте, заедьте отдельно: {offMap.map((s) => s.raw ?? s.a).join('; ')}
                </p>
              )}
              {!onMap.length && <p className="hint">В этот день в городе нет магазинов акции.</p>}
            </section>
          </div>

          <div className="route__main">
            <div className="route__maptools">
              <button type="button" className={`button button--small ${picking === 'start' ? 'button--primary' : ''}`} onClick={() => setPicking(picking === 'start' ? null : 'start')}>
                {picking === 'start' ? 'Нажмите на карту — там склад' : start ? 'Переставить склад' : 'Указать склад на карте'}
              </button>
              <button type="button" className={`button button--small ${picking === 'extra' ? 'button--primary' : ''}`} onClick={() => setPicking(picking === 'extra' ? null : 'extra')}>
                {picking === 'extra' ? 'Готово' : 'Добавить точку без адреса'}
              </button>
              {extras.length > 0 && (
                <button type="button" className="button button--small" onClick={() => setExtras([])}>
                  Убрать точки ({extras.length})
                </button>
              )}
            </div>
            {picking === 'extra' && (
              <p className="hint">
                Нажимайте на карту — каждая точка войдёт в маршрут. Имён и адресов сайт не спрашивает: точки живут только на этой странице и исчезнут, когда вы её закроете.
              </p>
            )}
            {/* класс меняем у обёртки: у самой карты Leaflet держит свои классы, и React не должен их затирать */}
            <div className={picking ? 'route__mapwrap route__mapwrap--picking' : 'route__mapwrap'}>
              <div ref={element} className="route__map" />
            </div>

            {plan && (
              <section className="feedback__panel route__sheet">
                <h2>Маршрутный лист · {city.name}</h2>
                <dl className="facts facts--cards">
                  <div>
                    <dt>{ordered.length}</dt>
                    <dd>{plural(ordered.length, ['остановка', 'остановки', 'остановок'])}</dd>
                  </div>
                  <div>
                    <dt>≈ {kmText(plan.roadKm)}</dt>
                    <dd>оценка: по прямой {kmText(plan.straightKm)} и запас на дороги</dd>
                  </div>
                  {totalKg > 0 && (
                    <div>
                      <dt>≈ {totalKg.toLocaleString('ru')} кг</dt>
                      <dd>{exactKg ? 'по итогам фонда для этих магазинов' : 'по среднему сбору магазина в прошлой акции'}</dd>
                    </div>
                  )}
                </dl>
                {totalKg > 0 && <p className="route__vehicle">{vehicleHint(totalKg)}.</p>}
                {!start && <p className="hint hint--warn">Склад не указан — маршрут посчитан от центра города. Нажмите «Указать склад на карте».</p>}

                <ol className="route__stops">
                  {ordered.map((stop, i) => (
                    <li key={stop.key}>
                      <b>{stop.title}</b>
                      <span>
                        {[stop.note, i > 0 || start ? `${kmText(plan.legs[i] * ROAD_FACTOR)} от предыдущей` : '', stop.kg ? `≈ ${Math.round(stop.kg)} кг` : '', stop.approximate ? 'место на карте примерное — сверьте адрес' : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </li>
                  ))}
                </ol>

                <div className="tool__actions route__actions">
                  {links.map((link, i) => (
                    <a key={link} className="button button--small button--primary" href={link} target="_blank" rel="noreferrer">
                      {links.length > 1 ? `Навигатор, часть ${i + 1}` : 'Открыть в Яндекс Картах'}
                    </a>
                  ))}
                  <button type="button" className="button button--small" onClick={copy}>
                    Скопировать для водителя
                  </button>
                  <button type="button" className="button button--small" onClick={() => window.print()}>
                    Напечатать
                  </button>
                </div>
                {note && (
                  <p className="card__note" role="status">
                    {note}
                  </p>
                )}
                <p className="poster__fine">
                  Порядок объезда посчитан по расстоянию по прямой: дорог, пробок и одностороннего движения сайт не знает — точный путь и время покажет навигатор. Вес — оценка,
                  а не обещание. Заберите продукты после того, как волонтёры закончат смену.
                </p>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
