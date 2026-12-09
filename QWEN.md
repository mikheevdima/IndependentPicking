# QWEN.md — рабочий журнал проекта

MVP приложения «Отбор товара»: Android APK (Capacitor) для ТСД/смартфона. Спецификация: [SPEC.md](SPEC.md).
Правила работы: по одному шагу из SPEC §12, затем стоп и отчёт; после каждого шага `npm run build` и `npm test` зелёные.

## Стек

- Сейчас: TypeScript 5.9 (strict), vitest 3.2, Node >= 18 (фактически v24).
- Server: Fastify 5 + better-sqlite3 13 (нативный модуль, предсобранный бинарник), CommonJS.
- Client: React 18.3 + Vite 7 + react-router-dom 7, CSS-modules, тёмная тема; Capacitor 9
  (`@capacitor/core|cli|android`), android-проект сгенерирован (`cap add android`).
- Сканер: keyboard-wedge + камера `@capacitor-mlkit/barcode-scanning` 8.2 (startScan + слушатель barcodesScanned).
- По плану (SPEC §2), добавляется по шагам: idb-keyval (шаг 7); e2e — Playwright (шаг 8).
- Сборка APK (шаг 8): JDK 17+, Android SDK (Android Studio), `npx cap sync android` + `gradlew assembleDebug`.

## Команды

- `npm install` — установка зависимостей.
- `npm run build` — сборка сервера (`tsc`, выход в `dist/`) и клиента (`tsc --noEmit` + `vite build`, выход в `client/dist`).
- `npm test` — unit- и контрактные тесты (`vitest run`, включая `client/tests`).
- `npm run dev` — сборка + мок-сервер (порт 3000) и Vite dev-сервер (порт 5173, прокси `/api` → 3000).
  Открыть http://localhost:5173. Отдельно: `dev:server`, `dev:client`.
  Env сервера: `PORT`, `DB_PATH` (по умолчанию `server/picking.db`, `:memory:` для сброса),
  `LATENCY_MS` (по умолчанию 200), `FAIL_RATE` (0…1, принудительные 500 `E_NETWORK`).
  Env клиента: `VITE_API_BASE_URL` (baseUrl для APK; пусто → относительные запросы через прокси).

## Структура (текущая)

```
shared/            types.ts, errorCodes.ts (8 кодов SPEC §7 + E_NOT_FOUND), picking.ts (чистые переходы задания)
server/            index.ts (точка входа), app.ts (Fastify + хуки latency/fail), db.ts (SQLite),
                   httpError.ts, routes/tasks.ts, routes/confirmations.ts, seed.ts
client/            index.html, vite.config.ts, tsconfig.json (noEmit, Bundler, react-jsx)
client/src/data/   DataSource.ts (интерфейс + DataSourceError), HttpDataSource.ts, MockDataSource.ts,
                   log.ts (кольцевой лог 1000 записей + выгрузка JSON),
                   queue.ts (FIFO-очередь в IndexedDB, backoff), cache.ts (кэш чтений),
                   QueueContext.tsx (провайдер + фоновая синхронизация)
client/src/        App.tsx, main.tsx, styles/global.css, i18n/ru.ts,
                   domain/ (pickMachine.ts, validators.ts, types.ts re-export),
                   hooks/ (useOnline, useScanner, useFeedback, useTaskLoad, useCommit),
                   screens/TaskList/ (экран + taskList.ts),
                   screens/PickWindow/ (index, Header, ProductCard, Footer, PickDialogs, Stepper, ScanField, stepperItems.ts),
                   screens/QtyDialog/, screens/ReasonDialog/, screens/Summary/ (index, counts.ts, duration.ts),
                   screens/Attention/ (экран «требует внимания»)
client/tests/      taskList.test.ts, validators.test.ts, pickMachine.test.ts, log.test.ts,
                   stepperItems.test.ts, summary.test.ts, queue.test.ts, cache.test.ts
android/           Capacitor-проект (сгенерирован cap add android)
scripts/dev.mjs    поднимает сервер + Vite одной командой
tests/             seed.test.ts, contractSuite.ts (общий набор), contract.mock.test.ts,
                   contract.http.test.ts (реальный HTTP), server.test.ts (FAIL_RATE/LATENCY_MS)
docs/              barcodes.md
SPEC.md  QWEN.md  README.md  package.json  tsconfig.json  capacitor.config.ts
```

Целевая структура — SPEC §11; из недостающего: `docs/flows.md`, e2e (шаг 8).

## Принятые решения

- Один корневой `package.json` без монорепо-тулинга; зависимости добавляются строго по мере необходимости шага.
- `tsconfig.json` покрывает `shared/server/tests/client/src/data` (CommonJS, lib DOM для fetch).
  `client/tsconfig.json` — отдельный (noEmit, ESNext/Bundler, react-jsx, типы vite/client).
- EAN-13 в seed вычисляется с контрольной цифрой; валидность проверяется тестом.
- Seed покрывает оба режима конечной ячейки: task-2 — `per_task` (`T-01`), task-1/task-3 — `per_line`.
- **Шаг 2:** логика переходов задания — чистые функции в `shared/picking.ts` (start/release/confirm/finish);
  сервер и `MockDataSource` используют её, контрактные тесты гоняют один набор против обеих реализаций.
- **Шаг 2 (подтверждено 2026-12-08):** код `E_NOT_FOUND` (404 для неизвестных заданий/строк) —
  в SPEC §7 кода для «не найдено» нет.
- **Шаг 2 (подтверждено 2026-12-08):** форматы ответов, не заданные спекой: start/release → обновлённый `PickTask`;
  finish → `TaskSummary` (task + счётчики строк picked/short/skipped + qtyPlanned/qtyPicked).
- **2026-12-08, решение пользователя:** платформа — нативное Android-приложение (APK) через Capacitor,
  не браузер. Сканер — оба режима: keyboard-wedge (ТСД) и камера смартфона (`@capacitor-mlkit/barcode-scanning`).
  SPEC.md обновлён (§2, §9, §10, §11, §12, §13.12, §15 закрыт). Остальные допущения спеки приняты («все ок»).
- **Шаг 2:** блокировка хранится в колонке `tasks.lockedBy` (не в модели `PickTask` — поля не выдумываем);
  оператор по умолчанию `operator-1`; release снимает блокировку, статус остаётся `in_progress`.
- **Шаг 2:** confirm требует `in_progress`; пропуск = qty 0 + причина (сканы не проверяются);
  недостача (qty < остатка) требует причину; finish запрещён при незакрытых строках (`E_LINE_CLOSED`),
  повторный finish идемпотентен; старт `done`-задания → `E_TASK_LOCKED`.
- **Шаг 2:** при `per_line` сервер принимает любую непустую конечную ячейку (вопрос о валидации открыт, шаг 6);
  при `per_task` — строгое равенство `task.destCell`.
- **Шаг 2:** невалидное тело запроса → 400 `E_QTY` с details.validation (ближайший код из §7);
  неожиданные ошибки сервера → 500 `E_NETWORK`.
- **Шаг 3:** `npm run dev` поднимает сервер + Vite через `scripts/dev.mjs` (без новых зависимостей);
  Vite проксирует `/api` на localhost:3000. Для APK baseUrl задаётся `VITE_API_BASE_URL`.
- **Шаг 3:** поиск в списке — по номеру задания; «Начать отбор» берёт новое задание с высшим приоритетом
  (при равенстве — раньше созданное); клик по строке списка тоже стартует задание (в работе — возобновляет).
- **Шаг 3:** `E_TASK_LOCKED` при старте → баннер «Задание занято другим оператором» + обновление списка.
  Индикатор сети — `useOnline`; бейдж офлайн-очереди появится на шаге 7.
- **Шаг 3:** `screens/PickWindow` — заглушка до шага 4. UI-тестов с DOM нет (jsdom не входит в §2):
  чистая логика списка покрыта тестами, рендер проверен смоуком, полноценные e2e — шаг 8 (Playwright).
- **Шаг 3:** версии: Vite 7 + @vitejs/plugin-react 5 (plugin-react 6 требует Vite 8, несовместимый
  с vitest 3.2); Capacitor 9, телеметрия CLI отключена.
- **Шаг 4:** `pickMachine` — чистый reducer (SPEC §5): шаги SCAN_PRODUCT/SCAN_SOURCE_CELL/ENTER_QTY/
  SCAN_DEST_CELL/COMMIT/TASK_DONE; `scanOrder` (product_first/cell_first); per_task — скан конечной
  ячейки задания до первой строки (lineId=null на шаге SCAN_DEST_CELL), между строками ячейка сохраняется;
  BACK («Исправить») разрешён до COMMIT; двойной скан < 800 мс игнорируется.
- **Шаг 4:** идемпотентность commit: ключ генерится при входе в COMMIT (uuid в действии, reducer чистый),
  retry сохраняет ключ; `commitAttempt` защищает от повторной отправки в UI (в т.ч. StrictMode).
- **Шаг 4:** ручной ввод ШК: разрешён в dev-режиме Vite и при `VITE_ALLOW_MANUAL_BARCODE=true`;
  в проде keyboard-wedge распознаётся по скорости ввода (паузы ≤ 50 мс между символами), paste запрещён.
  Камера — только на нативной платформе (`Capacitor.isNativePlatform()`), форматы EAN-13/Code128.
- **Шаг 4:** обратная связь (§6): вспышка 150 мс, beep (Web Audio), vibrate; тумблеры звук/вибрация
  в шапке, настройки в localStorage. Esc = назад; F2/F4 появятся на шаге 5.
- **Шаг 4:** количество вводится инлайн в поле скана (модалка keypad — шаг 5); недостача/пропуск — шаг 5;
  TASK_DONE — заглушка до итога (шаг 6); ошибка сети на COMMIT — баннер + retry (очередь — шаг 7);
  E_TASK_LOCKED при загрузке/commit → возврат на список.
- **Шаг 5:** сервер (`shared/picking.ts`): при наличии `shortageReason` сканы не проверяются —
  недостача/пропуск доступны на любом шаге (SPEC §5), сканы могут быть неполными; контрактный тест добавлен.
- **Шаг 5:** SHORTAGE — qty 0…остаток−1 + обязательная причина (qty 0 сервер закрывает как skipped);
  SKIP — qty 0 + причина; оба действия → COMMIT с тем же механизмом идемпотентности.
  CONFIRM_QTY доступен и на SCAN_DEST_CELL (правка количества до размещения).
- **Шаг 5:** QtyDialog — keypad 0–9, ±, ⌫, «Всё планом», Enter = подтвердить; ReasonDialog — обязательный
  выбор из 4 причин, стрелки + Enter; Esc закрывает модалку (capture-фаза блокирует BACK окна отбора).
  F2 = количество (на ENTER_QTY/SCAN_DEST_CELL), F4 = пропуск; кнопки «Кол-во»/«Недостача»/«Пропустить»
  в нижней панели.
- **Шаг 5:** лог событий — кольцевой буфер 1000 записей в памяти (scan/step/error/action; sync добавится
  на шаге 7), кнопка «Выгрузить лог JSON» в списке заданий. Персистентность лога не требуется спекой.
- **Шаг 5:** декомпозиция окна отбора под лимит 300 строк: Header, ProductCard, Footer, PickDialogs,
  stepperItems.ts (чистая, с тестами), хуки useTaskLoad/useCommit.
- **Шаг 6:** время задания — серверная колонка `tasks.startedAt` (ставится при первом start,
  миграция ALTER TABLE для старых БД); `TaskSummary` расширен `startedAt/finishedAt`
  (модель `PickTask` из SPEC §4 не меняется). Итоговый экран `screens/Summary`: счётчики строк
  (picked/short/skipped), количества план/факт, время после finish; кнопка «Завершить задание»
  вызывает `finishTask`, после успеха — «К списку заданий». Повторный finish идемпотентен,
  вход в done-задание запрещён (сервер E_TASK_LOCKED + клиентский экран «Задание уже завершено»).
- **Шаг 6:** `per_line` — валидной считается любая непустая конечная ячейка (принятое допущение,
  сервер и клиент согласованы); `per_task` — строгое равенство `task.destCell`, скан один раз при старте.
- **Шаг 7:** оптимистичный COMMIT: `useCommit` применяет подтверждение локально через
  `shared/picking.applyConfirmation`, UI сразу идёт дальше, подтверждение ставится в очередь;
  серверные ошибки всплывают в очереди/экране «требует внимания», а не в окне отбора.
- **Шаг 7:** очередь FIFO в IndexedDB (`idb-keyval`, ключ `picking.queue`), переживает перезапуск;
  backoff 1/3/10/30 с, 5 попыток → статус `attention`; офлайн (navigator.onLine=false) попытки
  не тратятся — отправка ждёт сети; тик синхронизации 500 мс, одна отправка за раз.
- **Шаг 7:** экран «требует внимания» (`/attention`): повтор (сброс попыток) и удаление
  (через confirm — факт отбора теряется); жёлтый бейдж «не синхронизировано: N» в списке.
- **Шаг 7:** кэш чтений (`picking.cache.tasks`, `picking.cache.task.<id>`): список и активное
  задание offline открываются из кэша (только `in_progress`); успешные чтения и синк обновляют кэш;
  список перезагружается при появлении сети. Старт задания offline невозможен (нужен сервер/блокировка).
- **Шаг 7:** finish на итоге заблокирован, пока по заданию есть несинхронизированные подтверждения
  (подсказка «Ожидание синхронизации: N»); события `sync` пишутся в кольцевой лог.
- **Шаг 8:** e2e — Playwright, viewport 480×800, workers=1 (общий сервер с :memory: БД),
  задания распределены между сценариями (task-1 happy, task-2 негативные, task-3 offline);
  webServer сам поднимает `npm run dev`. Полировка проверена скриншотами (scripts/screenshots.mjs).
- **Шаг 8:** `android.overridePathCheck=true` в gradle.properties — путь проекта с кириллицей
  («Проекты»), AGP на Windows иначе отказывается собирать (обход из b.android.com/95744).
  Сборка: JAVA_HOME → JBR Studio, ANDROID_HOME → SDK; `gradlew assembleDebug` — успешно.

## Открытые вопросы

- SPEC §15 закрыт 2026-12-08 (APK/Capacitor, оба сканера, остальные допущения приняты).
- В режиме `per_line` у `PickLine` нет поля ожидаемой конечной ячейки. Принятое поведение (шаг 6):
  сервер и клиент принимают любую непустую конечную ячейку; поле в модель не добавляли.
- **2026-12-09: git инициализирован, шаги 1–6 закоммичены и запушены** в
  https://github.com/mikheevdima/IndependentPicking (ветка `main`, история объединена со стартовым
  коммитом GitHub; `.gitignore` объединён с Android-шаблоном). Точка возврата перед шагом 7 есть.
- Дизайн-решения шага 7 реализованы по предложенным дефолтам (2026-12-09, см. «Принятые решения»);
  полный offline-сценарий будет проверен в e2e (шаг 8).
- **2026-12-09: SDK установлен** (пользователь прошёл мастер Studio): Platform 37, build-tools,
  platform-tools, лицензии; debug-APK собран. Осталось непроверенным: прогон happy-path
  на реальном устройстве/эмуляторе с обоими сканерами (критерий 12, часть про устройство).

## Что сделано / что осталось

- [x] Шаг 1: каркас, `shared/types.ts`, `shared/errorCodes.ts`, seed + тесты, `SPEC.md`, `QWEN.md`, `README.md`, `docs/barcodes.md`.
- [x] Шаг 2: мок-сервер (Fastify + better-sqlite3), `DataSource` + `HttpDataSource`/`MockDataSource`,
      контрактные тесты (14 сценариев × 2 реализации), `FAIL_RATE`/`LATENCY_MS`, скрипт `dev`. 36 тестов зелёные.
- [x] Шаг 3: клиент React + Vite + Capacitor (`cap add android`), экран списка заданий + «Начать отбор» + блокировка задания.
      40 тестов зелёные; смоук: Vite отдаёт приложение, прокси `/api` работает.
- [x] Шаг 4: `pickMachine` + validators + unit-тесты до UI (14+6 тестов); окно отбора, степпер,
      `useScanner` (keyboard-wedge + камера), `useFeedback`. 60 тестов зелёные; `cap sync android` выполнен.
- [x] Шаг 5: количество (модалка keypad), недостача, пропуск, причины, лог событий.
      75 тестов зелёные; `cap sync android` выполнен; смоук dev-режима пройден.
- [x] Шаг 6: конечная ячейка (`per_line`/`per_task`), `COMMIT`, переходы между строками, итог, завершение.
      79 тестов зелёные; смоук по HTTP: start → 3 подтверждения → finish (итог со временем).
- [x] Шаг 7: офлайн-очередь (IndexedDB/idb-keyval), оптимистичный COMMIT, идемпотентность,
      кэш чтений, индикаторы сети, экран «требует внимания». 85 тестов зелёные; `cap sync android`.
- [x] Шаг 8: Playwright e2e — 6 сценариев зелёные (happy-path, неверный товар, неверная ячейка,
      границы количества, двойной Enter без дубля, offline-синхронизация); полировка 480×800
      проверена скриншотами; `docs/flows.md`, финальный README; **debug-APK собран**
      (`android/app/build/outputs/apk/debug/app-debug.apk`, 28 МБ, `gradlew assembleDebug`).