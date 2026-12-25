import { FORMAT } from './core.js';
const at = 1776000000000;
export const seed = lang => ({
  format: FORMAT,
  notes: lang === 'ru' ? [
    {id:'sample-release',title:'План релиза',tags:['разработка','релиз'],created:at,updated:at+3000,markdown:`# Тихий релиз

Рабочий список для вымышленного проекта **Horizon Studio**. Наша цель — небольшой, но проверенный релиз вместо десятка сырых функций.

## Перед публикацией

- [x] Проверить основной сценарий
- [x] Обновить README на двух языках
- [ ] Снять свежие скриншоты
- [ ] Проверить архив исходников

> Красивый релиз начинается с того, что продукт действительно работает.

## Контроль качества

1. Открыть приложение с чистого браузера.
2. Проверить ввод и экспорт на узком экране.
3. Описать ограничения честно.

Выполнить тесты:

\`\`\`sh
npm test
\`\`\`

## Заметки

Сначала стабильность. Затем визуальные детали. Ссылки на документацию добавляем после проверки.`},
    {id:'sample-design',title:'Полевые заметки о дизайне',tags:['дизайн','идеи'],created:at,updated:at+2000,markdown:`# Рабочая эстетика

Холодные нейтральные оттенки, спокойная типографика, понятная плотность информации. Цвет подчёркивает действия, но не спорит с ними.

## Система

- Графитовый фон.
- Один основной акцент.
- Текст читается без масштабирования.
- Важные кнопки заметны с первого взгляда.

---

*Проверяйте интерфейс на телефоне, а не только на красивом макете.*`},
    {id:'sample-guide',title:'Шпаргалка Markdown',tags:['справка','тексты'],created:at,updated:at+1000,markdown:`# Markdown в NoteWeave

## Поддерживаемый синтаксис

**Жирный**, *курсив*, \`код\`, списки, цитаты, заголовки и блоки кода.

- [x] Обычный список задач
- [ ] Визуальный список, редактируемый слева

[Документация Markdown](https://commonmark.org/help/)

HTML не исполняется: <strong>это просто текст</strong>.

Синтаксис изображений остаётся текстом, а удалённые изображения не загружаются.`},
  ] : [
    {id:'sample-release',title:'Release checklist',tags:['development','release'],created:at,updated:at+3000,markdown:`# A quiet release

A working checklist for the fictional **Horizon Studio** project. The goal is a small, tested release rather than a dozen unfinished features.

## Before publishing

- [x] Validate the main user flow
- [x] Update both README languages
- [ ] Capture fresh screenshots
- [ ] Check the source archive

> A beautiful release starts with a product that actually works.

## Quality review

1. Open from a clean browser.
2. Test input and export on a narrow screen.
3. Describe limitations honestly.

Run the suite:

\`\`\`sh
npm test
\`\`\`

## Notes

Stability first, visual polish second. Add documentation links after checking the relevant sources.`},
    {id:'sample-design',title:'Design field notes',tags:['design','ideas'],created:at,updated:at+2000,markdown:`# A working aesthetic

Cool neutrals, quiet typography, and readable information density. Use color to guide a decision, not to compete with it.

## System

- Graphite canvas.
- A single active accent.
- Readable text without zoom.
- Useful actions visible at first glance.

---

*Test a real interface on a phone, not only a handsome mockup.*`},
    {id:'sample-guide',title:'Markdown field guide',tags:['reference','writing'],created:at,updated:at+1000,markdown:`# Markdown in NoteWeave

## Supported syntax

**Bold**, *italic*, \`inline code\`, lists, quotes, headings, and fenced code.

- [x] An ordinary task list
- [ ] A visual checklist controlled by the source

[Markdown documentation](https://commonmark.org/help/)

HTML is not executed: <strong>this stays plain text</strong>.

Remote images are never embedded; their Markdown syntax stays visible as text.`},
  ],
});
