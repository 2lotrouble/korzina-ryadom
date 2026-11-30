// Подключает итоги по магазинам к странице «Спасибо».
// Запуск: npm run data:results -- --file путь/к/выгрузке.csv [--id 2026-11]
// В выгрузке нужны колонки «Адрес» (как в таблице акции) и «Кг». Результат — src/data/store-results.json.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { storeResults } from './lib/results.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : undefined
}

const file = arg('file')
if (!file) {
  console.error('Укажите файл: npm run data:results -- --file выгрузка.csv')
  process.exit(1)
}

const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/campaign.json'), 'utf8'))
const id = arg('id') ?? campaign.campaign.id
if (id !== campaign.campaign.id) {
  console.error(`На сайте сейчас акция ${campaign.campaign.id}, а итоги — для ${id}. Сначала обновите таблицу акции.`)
  process.exit(1)
}

const known = new Set(campaign.stores.map((s) => s.id))
const { byId, unknown, bad } = storeResults(fs.readFileSync(file, 'utf8'), known)

const outFile = path.join(ROOT, 'src/data/store-results.json')
const all = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {}
all[id] = byId
fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(all, null, 1) + '\n')

const total = Object.values(byId).reduce((sum, kg) => sum + kg, 0)
console.log(`Магазинов с итогом: ${Object.keys(byId).length} из ${known.size}, всего ${Math.round(total).toLocaleString('ru')} кг`)
if (unknown.length) console.log(`Адресов, которых нет в таблице акции: ${unknown.length}`)
for (const address of unknown.slice(0, 20)) console.log('  ! ' + address)
if (bad.length) console.log(`Строк без адреса или с непонятным весом: ${bad.length}`)
console.log(`Записано: ${path.relative(ROOT, outFile)}. Осталось пересобрать сайт: npm run build`)
