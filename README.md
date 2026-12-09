# Отбор товара — MVP

Android-приложение (APK, Capacitor) для кладовщика на ТСД (480×800, сканер keyboard-wedge)
и смартфоне (сканирование камерой): задания на отбор, пошаговое ведение оператора
с обязательным сканированием товара, ячейки-источника, количества и конечной ячейки.
Прогресс только по успешному сканированию; офлайн-очередь подтверждений с идемпотентностью.
Тот же код работает в браузере на ПК для отладки.

Спецификация: [SPEC.md](SPEC.md). Журнал и статус: [QWEN.md](QWEN.md).
Потоки экранов: [docs/flows.md](docs/flows.md). ШК для тестов: [docs/barcodes.md](docs/barcodes.md).

## Быстрый старт

```bash
npm install        # зависимости
npm run dev        # мок-сервер (3000) + Vite (5173) → открыть http://localhost:5173
```

В dev-режиме ШК можно вбивать в поле скана вручную (в production — только сканер).
Коды товаров/ячеек и негативные сценарии — [docs/barcodes.md](docs/barcodes.md).

## Команды

```bash
npm run dev          # сборка + сервер + Vite одной командой
npm run dev:server   # только мок-сервер
npm run dev:client   # только Vite (прокси /api → localhost:3000)
npm run build        # сборка сервера (tsc) и клиента (tsc --noEmit + vite build)
npm test             # unit- и контрактные тесты (vitest, 85)
npm run test:e2e     # Playwright e2e: happy-path, 3 негативных, двойной скан, offline (6)
```

Env сервера: `PORT` (3000), `DB_PATH` (`server/picking.db`, можно `:memory:`),
`LATENCY_MS` (200), `FAIL_RATE` (0…1 — доля принудительных ошибок 500).
Env клиента: `VITE_API_BASE_URL` (адрес сервера для APK; пусто → относительные запросы),
`VITE_ALLOW_MANUAL_BARCODE=true` (ручной ввод ШК в production-сборке).

## Сборка APK

Требования: JDK 17+ (подойдёт JBR из Android Studio), Android SDK c Platform 37
(устанавливается мастером первого запуска Android Studio или sdkmanager).

```bash
npm run build                 # web-ассеты в client/dist
npx cap sync android          # копирование ассетов и плагинов в android/
cd android
gradlew assembleDebug         # APK: android/app/build/outputs/apk/debug/app-debug.apk
gradlew installDebug          # установка на подключённое устройство (отладка по USB)
```

Для CLI-сборки: `JAVA_HOME` → JBR (`C:\Program Files\Android\Android Studio\jbr`),
`ANDROID_HOME` → SDK (`%LOCALAPPDATA%\Android\Sdk`) либо `android/local.properties` с `sdk.dir`.
Адрес мок-сервера в APK задаётся `VITE_API_BASE_URL` при сборке клиента (сервер должен быть
доступен устройству по сети).

## API (контракт будущей WMS, SPEC §8)

- `GET /api/tasks?status=new,in_progress` — список заданий
- `GET /api/tasks/:id` — задание со строками
- `POST /api/tasks/:id/start` — взять в работу (409 `E_TASK_LOCKED`, если занято)
- `POST /api/tasks/:id/release` — снять блокировку
- `POST /api/tasks/:id/confirmations` — подтверждение отбора (идемпотентно по `idempotencyKey`)
- `POST /api/tasks/:id/finish` — завершить, вернуть итог (счётчики + время)

Ошибки: `{ "error": { "code", "message", "details" } }`.

## Структура

```
shared/          типы, коды ошибок, чистая логика переходов задания (picking.ts)
server/          мок-сервер Fastify + better-sqlite3, seed-данные
client/          React 18 + Vite: экраны, домен (pickMachine/validators), hooks, data/
                 (DataSource, очередь, кэш, лог), i18n
client/tests/    unit-тесты логики (vitest)
e2e/             Playwright-сценарии (viewport 480×800)
android/         Capacitor-проект для сборки APK
scripts/         dev.mjs (сервер + Vite), screenshots.mjs (скриншоты экранов)
tests/           контрактные тесты DataSource (Mock + реальный HTTP), seed, env-флаги
docs/            barcodes.md, flows.md
```

## Тестирование без сканера

ШК товаров, адреса ячеек и коды для негативных сценариев — [docs/barcodes.md](docs/barcodes.md).
Ручной ввод ШК разрешён в dev-режиме Vite и при `VITE_ALLOW_MANUAL_BARCODE=true`;
в production-сборке — только сканер (keyboard-wedge или камера).

## Статус

Шаги 1–8 (SPEC §12) завершены: каркас, мок-сервер, клиент, окно отбора, модалки, итог,
офлайн-очередь, e2e (6 сценариев, включая offline-синхронизацию без дублей), полировка 480×800,
документация, **debug-APK собран** (`android/app/build/outputs/apk/debug/app-debug.apk`).
Прогон happy-path на реальном устройстве с обоими сканерами — по мере подключения устройства.

Примечание: путь проекта содержит кириллицу, поэтому в `android/gradle.properties` стоит
`android.overridePathCheck=true` (обход предупреждения AGP, b.android.com/95744).