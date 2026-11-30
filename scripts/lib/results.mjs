// Итоги по магазинам: выгрузка фонда «адрес, кг» → «номер магазина → кг» для страницы «Спасибо».
// Номер магазина считается из адреса так же, как при сборке сайта, поэтому адрес должен быть записан как в таблице акции.

import { parseCsv } from './csv.mjs'
import { hashId } from './id.mjs'

/** «73», «73,5», «73.5 кг», «1 250» → число; всё непонятное → null */
export function parseKg(value) {
  const text = String(value ?? '')
    .replace(/[\s ]/g, '')
    .replace(',', '.')
    .replace(/кг\.?$/i, '')
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  return Number(text)
}

/**
 * @param {string} text CSV с колонками «Адрес» и «Кг» (или «Вес»); разделитель — запятая или точка с запятой
 * @param {Set<string>} [knownIds] номера магазинов акции — чтобы заметить адреса, которых в ней не было
 * @returns {{ byId: Record<string, number>, unknown: string[], bad: string[] }}
 */
export function storeResults(text, knownIds) {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0]
  const [header, ...rows] = parseCsv(text, firstLine.includes(';') ? ';' : ',')
  if (!header) throw new Error('Файл пустой')
  const names = header.map((h) => h.trim().toLowerCase())
  const iAddress = names.findIndex((h) => h.startsWith('адрес'))
  const iKg = names.findIndex((h) => h.startsWith('кг') || h.startsWith('вес') || h.includes('килограмм'))
  if (iAddress < 0 || iKg < 0) throw new Error('В файле нужны колонки «Адрес» и «Кг»')

  const byId = {}
  const unknown = []
  const bad = []
  for (const row of rows) {
    const address = (row[iAddress] ?? '').trim()
    const kg = parseKg(row[iKg])
    if (!address || kg === null) {
      bad.push(address || '(пустой адрес)')
      continue
    }
    const id = hashId(address)
    if (knownIds && !knownIds.has(id)) {
      unknown.push(address)
      continue
    }
    byId[id] = Math.round(((byId[id] ?? 0) + kg) * 10) / 10
  }
  return { byId, unknown, bad }
}
