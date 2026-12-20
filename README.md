# konspekt-gen

Генератор рукописных конспектов из TXT и Markdown. CLI сохраняет многостраничный PDF для печати или отдельные SVG-страницы для перьевого плоттера. В Markdown можно стилизовать рисунки и формулы LaTeX под почерк основного текста.

## Установка и сборка

Для сборки и запуска скриптов проекта используйте Node.js 24 и pnpm 10. Собранные CLI и Node-библиотека работают на Node.js 22 и новее.

```bash
git clone https://github.com/bors2908/konspekt-generator.git
cd konspekt-generator
pnpm install
pnpm fonts
pnpm build:node
pnpm cli --help
```

Команда `pnpm fonts` скачивает шрифты в `public/fonts/`. В примерах используется Pecita с поддержкой кириллицы. Через `--font` можно передать свой TTF или OTF. Команда `pnpm test` запускает тесты, `pnpm build` собирает Node-пакет и веб-версию.

## PDF из командной строки

CLI принимает один файл `.txt` или `.md` в UTF-8. Если опустить `--output`, PDF сохранится рядом с исходником.

```bash
pnpm cli --font ./public/fonts/Pecita.ttf --output ./primer.pdf ./themes/07-krovenosnaya-sistema.txt
```

| Параметр | Действие |
| --- | --- |
| `--sheet a5\|a4\|school` | Формат страницы. По умолчанию A5. |
| `--size <мм>` | Размер почерка. По умолчанию 4.2 мм. |
| `--cells-per-line <число>` | Высота строки в клетках. По умолчанию две клетки по 5 мм. |
| `--no-grid --no-rule` | Отключает клетку и красную линию. Флаги работают независимо. |
| `--no-blots --no-fixes` | Отключает кляксы и описки. Флаги работают независимо. |
| `--page-numbers` | Добавляет номера страниц. |
| `--seed <целое>` | Фиксирует вариации почерка при повторном рендере. |

Для двусторонней печати тетради A5 на листах A4 используйте `--booklet`.

```bash
pnpm cli --font ./public/fonts/Pecita.ttf --sheet a5 --booklet --signature 4 ./themes/07-krovenosnaya-sistema.txt
```

`--signature` задаёт число листов в тетрадке, `0` собирает все листы в одну. `--binding right` меняет сторону сшивки, `--flip-backs` поворачивает обороты на 180°. Печатайте в масштабе 100 %.

## Markdown, SVG и LaTeX

В исходнике используйте `![Подпись](./images/figure.svg)` для рисунка, `$x_1$` для строчной формулы и отдельные строки с `$$` вокруг блочной формулы. Пути к SVG и PNG считаются от каталога файла Markdown.

```bash
pnpm cli --font ./public/fonts/Pecita.ttf --sheet a4 \
  --handwritten-images --handwritten-latex \
  --paragraph-gap 2 --block-gap-before 0 --block-gap-after 0 \
  --no-grid --no-rule --output ./tema-1.pdf "./Тема 1.md"
```

- `--images` выводит SVG и PNG цветом чернил. `--handwritten-images` дополнительно стилизует линии SVG и выводит подписи из элементов `<text>` шрифтом конспекта, если в нём есть нужные символы.
- `--latex` рисует формулы через MathJax. `--handwritten-latex` дополнительно стилизует глифы и линии формул.
- `--paragraph-gap` задаёт дополнительный зазор между абзацами. `--block-gap-before` и `--block-gap-after` задают зазоры вокруг отдельных формул и рисунков. Все три значения задаются в миллиметрах, по умолчанию равны половине строки и допускают `0`. Между соседними блоками берётся больший из двух зазоров.

В PDF-режиме отрисовка изображений и формул включается соответствующими флагами. Остальная разметка Markdown передаётся как текст.

Для пакетного PDF-рендера файлов из `themes/` есть команда `pnpm batch`. Результаты сохраняются в `out/`. Флаг `--merge` дополнительно создаёт общий PDF. Для стилизации Markdown или экспорта SVG запускайте CLI для каждого исходника.

## SVG для перьевого плоттера

```bash
pnpm cli --font ./public/fonts/Pecita.ttf --plotter --sheet a4 \
  --pen-width 0.25 --output ./tema-1-plotter "./Тема 1.md"
```

`--plotter` сохраняет страницы как `page-001.svg`, `page-002.svg` и далее. Укажите новую или пустую папку через `--output`. По умолчанию CLI создаст папку с суффиксом `-plotter` рядом с исходником.

В SVG остаются чёрные незалитые пути по центру штрихов на прозрачном фоне. Генератор автоматически отключает клетку, красную линию, нажим, кляксы и описки. `--pen-width` задаёт толщину путей в SVG в миллиметрах, по умолчанию 0.25 мм. Физическую толщину определяет перо. При импорте сохраняйте масштаб 100 % и выбирайте проход по путям SVG.

В этом режиме рисунки и формулы Markdown стилизуются автоматически. `--images` и `--latex` позволяют сохранить обычное начертание для соответствующих элементов. Режим `--booklet` доступен для PDF.

## Подключение из Node.js

После сборки выполните `npm pack ./dist-node` и установите созданный архив в нужном проекте через `npm install /путь/к/konspekt-gen-0.1.0.tgz`. Пакет включает ESM-модули, типы TypeScript и CLI, доступный через `npx konspekt --help`.

```js
import { readFile, writeFile } from 'node:fs/promises';
import { createPdfRenderer, createPlotterRenderer } from 'konspekt-gen';

const font = await readFile('./Pecita.ttf');
const sourcePath = './Тема 1.md';
const input = {
  sourcePath,
  text: await readFile(sourcePath, 'utf8'),
  sheet: 'a4',
  handwrittenImages: true,
  handwrittenLatex: true,
};

const renderPdf = createPdfRenderer(font);
const { bytes, pageCount } = await renderPdf(input);
await writeFile('./tema-1.pdf', bytes);
console.log(pageCount);

const renderPlotter = createPlotterRenderer(font);
const pages = await renderPlotter({ ...input, penWidth: 0.25 });
// pages содержит по одной SVG-строке на страницу.
```

## Исходный проект

[README исходного проекта](https://github.com/mikhail-krainev/konspekt-generator/blob/main/README.md) описывает редактор, настольное приложение и работу с печатными тетрадями.
