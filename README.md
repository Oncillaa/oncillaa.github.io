![Oncilla — Digital Archive design identity](assets/archive/profile.jpg)

# Oncilla Night Lab — демонстрации

## Флагманские приложения

[Открыть Flagship Collection](https://oncillaa.github.io/flagships/) · [Скачать все три для ПК](https://github.com/Oncillaa/oncilla-agent-desk/releases/download/v1.0.0/Oncilla-Flagships-1.0.zip) (Node.js 20+).

| Приложение | Назначение | Исходники |
| --- | --- | --- |
| [Agent Desk](https://oncillaa.github.io/flagships/agent-desk/) | Локальные задачи и ручная передача Codex/Claude; отдельный мост Ollama | [GitHub](https://github.com/Oncillaa/oncilla-agent-desk) |
| [Motion](https://oncillaa.github.io/flagships/motion/) | Редактор анимаций, ключевые кадры, WebM/PNG | [GitHub](https://github.com/Oncillaa/oncilla-motion) |
| [RepoGuard](https://oncillaa.github.io/flagships/repoguard/) | Локальный анализ выбранных файлов и отчёты | [GitHub](https://github.com/Oncillaa/oncilla-repoguard) |


## Мастерская приложений (15 инструментов)

Все приложения открываются прямо в [веб-мастерской](https://oncillaa.github.io/apps/) без учётной записи или API-ключа.
**[Готовые ZIP и полный исходный комплект](https://github.com/Oncillaa/oncilla-offline-studio/releases/tag/v1.1.0)**: автономные HTML без Node.js, расширенная локальная мастерская и исходники.

| Приложение | Назначение |
| --- | --- |
| [PatchDeck](https://oncillaa.github.io/apps/patchdeck/) | Ревью изменений Git |
| [SchemaCanvas](https://oncillaa.github.io/apps/schemacanvas/) | Схемы SQLite |
| [ClipForge Studio](https://oncillaa.github.io/apps/clipforge-studio/) | Редактирование SRT/VTT |
| [SpriteWorkbench](https://oncillaa.github.io/apps/spriteworkbench/) | Нарезка и анимация спрайтов |
| [RowScope](https://oncillaa.github.io/apps/rowscope/) | Просмотр и анализ CSV |
| [ScheduleForge](https://oncillaa.github.io/apps/scheduleforge/) | Расписание и .ics |
| [JsonVista](https://oncillaa.github.io/apps/jsonvista/) | Просмотр и сравнение JSON |
| [ColorForge](https://oncillaa.github.io/apps/colorforge/) | Мастерская цвета |
| [FormForge Studio](https://oncillaa.github.io/apps/formforge-studio/) | Конструктор форм |
| [Workflow Sketch](https://oncillaa.github.io/apps/workflow-sketch/) | Редактор блок-схем |
| [AssetInspector](https://oncillaa.github.io/apps/assetinspector/) | Проверка игровых ассетов |
| [NoteWeave](https://oncillaa.github.io/apps/noteweave/) | Локальные заметки |
| [TileForge](https://oncillaa.github.io/apps/tileforge/) | Редактор пиксельных карт |
| [FrameProof](https://oncillaa.github.io/apps/frameproof/) | Разметка скриншотов |
| [CardPress](https://oncillaa.github.io/apps/cardpress/) | Карточки для повторения |

Прежние девять демонстраций по-прежнему доступны на главной странице.


Статическая витрина девяти открытых проектов Oncilla. В каталоге есть поиск, фильтры по формату демонстрации, ссылки на исходники и релизы. Все обложки хранятся локально. Интернет нужен только для загрузки страницы GitHub Pages и перехода по внешним ссылкам на GitHub; демонстрации не используют внешние библиотеки, аналитику, формы отправки или API.

## Что именно открывается

| Проект | Формат |
| --- | --- |
| [TraceLens](tracelens/index.html) | Рабочее браузерное приложение: синтетический журнал по умолчанию, локальное чтение пользовательских JSONL/текстовых файлов, поиск, фильтры, шкала времени, экспорт выбранных строк. Файлы не отправляются по сети. |
| [AtlasForge Lite](atlasforge/index.html) | Интерактивный просмотр готового демонстрационного атласа: фильтрация спрайтов, выбор фона и координаты. Упаковка своих изображений выполняется CLI, не этой страницей. |
| [ContractLens](contractlens/index.html) | Интерактивный HTML-отчёт, созданный из синтетических OpenAPI-спецификаций. |
| [EvalLens](evallens/index.html) | Интерактивный HTML-отчёт на синтетических результатах оценивания модели. |
| [ReleaseProof](releaseproof/index.html) | Интерактивный HTML-отчёт на синтетическом архиве; есть второй пример с успешной проверкой манифеста. |
| [EnvCompass](envcompass/index.html) | Интерактивный HTML-отчёт на синтетическом наборе конфигураций; есть второй пример согласованных версий. |
| [MCP Inspector](mcp-inspector/index.html) | Интерактивный HTML-отчёт на синтетических экспортах MCP-инструментов. |
| [ContextParcel](contextparcel/index.html) | Интерактивный HTML-отчёт по синтетическому манифесту файлов; без содержимого исходников. |
| [SchemaDelta](schemadelta/index.html) | Интерактивный HTML-отчёт по двум синтетическим снимкам структуры SQLite. |

Только TraceLens принимает собственные данные через браузер. Для AtlasForge и семи генераторов отчётов работа со своими данными выполняется локальной CLI из исходного проекта или релиза. Просматривать демо можно без личных файлов, аккаунта и API-ключей.

## Локальный просмотр

Скачайте содержимое репозитория и из его корня запустите:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Откройте `http://127.0.0.1:8000/`. Сборка не требуется. Файл `.nojekyll` предназначен для публикации статических файлов через GitHub Pages. Внешние ссылки ведут только на публичные страницы проектов GitHub.

## Лицензия

[MIT](LICENSE), Oncilla. Исходный код каждой утилиты и её документация доступны в соответствующем репозитории.
