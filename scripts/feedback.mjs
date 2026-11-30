// Сводит отзывы получателей в одну сводку для страницы «Спасибо».
// Запуск: npm run data:feedback -- таблица-нко-1.csv таблица-нко-2.csv переписка.txt
// Подойдёт любой текст с кодами ответов: таблицы от кураторов, выгрузка чата. Повторы и битые коды пропускаются.
// Результат — src/data/feedback.json: по каждой акции число ответов и счётчики, без самих кодов.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MIN_ANSWERS, MISSING, USEFUL, findAnswers, tally, top } from './lib/feedback.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const files = process.argv.slice(2)
if (!files.length) {
  console.error('Укажите файлы с ответами: npm run data:feedback -- ответы-1.csv ответы-2.csv')
  process.exit(1)
}

const { answers, broken } = findAnswers(files.map((file) => fs.readFileSync(file, 'utf8')).join('\n'))
const campaigns = [...new Set(answers.map((a) => a.campaign))].sort()
const outFile = path.join(ROOT, 'src/data/feedback.json')
const all = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {}

for (const campaign of campaigns) {
  const { n, who, useful, missing } = tally(answers, campaign)
  all[campaign] = { n, who, useful, missing }
  console.log(`Акция ${campaign}: ответов ${n}${n < MIN_ANSWERS ? ` — на сайте сводка появится от ${MIN_ANSWERS}` : ''}`)
  console.log('  пригодилось: ' + top(useful, USEFUL).map((x) => `${x.name} (${x.count})`).join(', '))
  console.log('  не хватило:  ' + top(missing, MISSING).map((x) => `${x.name} (${x.count})`).join(', '))
}
if (broken) console.log(`Кодов с ошибкой: ${broken} — их стоит перепроверить у куратора`)
if (!campaigns.length) console.log('Кодов ответов в файлах не нашлось')

fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(all, null, 1) + '\n')
console.log(`Записано: ${path.relative(ROOT, outFile)}. Осталось пересобрать сайт: npm run build`)
