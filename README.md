# Отбор товара — MVP

Android-приложение (APK, Capacitor) для кладовщика на ТСД (480×800, сканер keyboard-wedge)
и смартфоне (сканирование камерой): задания на отбор, пошаговое ведение оператора
с обязательным сканированием товара, ячейки-источника, количества и конечной ячейки.
Прогресс только по успешному сканированию. Тот же код работает в браузере на ПК для отладки.

Полная спецификация: [SPEC.md](SPEC.md). Рабочий журнал и статус шагов: [QWEN.md](QWEN.md).

## Команды

```bash
npm install        # установка зависимостей
npm run dev        # сборка + мок-сервер (3000) + Vite (5173) → открыть http://localhost:5173
npm run dev:server # только мок-сервер
npm run dev:client # только Vite dev-сервер (прокси /api → localhost:3000)
npm run build      # сборка сервера (tsc) и клиента (tsc --noEmit + vite build)
npm test           # unit- и контрактные тесты (vitest)
```

Env-флаги мок-сервера: `PORT` (3000), `DB_PATH` (`server/picking.db`, можно `:memory:`),
`LATENCY_MS` (200 — искусственная задержка), `FAIL_RATE` (0…1 — доля принудительных ошибок 500).
Env клиента: `VITE_API_BASE_URL` — адрес сервера для APK (пусто → относительные запросы через прокси).

Пример: `set FAIL_RATE=0.3&& npm run dev` (Windows cmd).

Сборка APK (шаг 8): нужны JDK 17+ и Android SDK; `npx cap sync android` + `android\gradlew assembleDebug`.

## API (контракт будущей WMS, SPEC §8)

- `GET /api/tasks?status=new,in_progress` — список заданий
- `GET /api/tasks/:id` — задание со строками
- `POST /api/tasks/:id/start` — взять в работу (409 `E_TASK_LOCKED`, если занято)
- `POST /api/tasks/:id/release` — снять блокировку
- `POST /api/tasks/:id/confirmations` — подтверждение отбора (идемпотентно по `idempotencyKey`)
- `POST /api/tasks/:id/finish` — завершить, вернуть итог

Ошибки: `{ "error": { "code", "message", "details" } }`.

## Структура

```
shared/          общие типы, коды ошибок, чистая логика переходов задания (picking.ts)
server/          мок-сервер Fastify + better-sqlite3, seed-данные
client/          React 18 + Vite: экраны, hooks, i18n, data/ (DataSource, Http/Mock)
client/tests/    тесты логики экранов (vitest)
android/         Capacitor-проект для сборки APK
scripts/dev.mjs  запуск сервера + Vite одной командой
tests/           unit- и контрактные тесты (один набор против обеих реализаций DataSource)
docs/            barcodes.md — печатный лист ШК для тестов без сканера
```

## Тестирование без сканера

ШК товаров, адреса ячеек и коды для негативных сценариев — в [docs/barcodes.md](docs/barcodes.md).
Ручной ввод ШК разрешён в dev-режиме Vite и при `VITE_ALLOW_MANUAL_BARCODE=true`;
в production-сборке — только сканер (keyboard-wedge или камера).

## Статус

Шаги 1–7 из 8 (SPEC §12) завершены: каркас, типы, seed, мок-сервер, `DataSource`, контрактные тесты,
клиент React + Vite + Capacitor, список заданий, машина состояний отбора, окно отбора со сканером,
модалки количества и причин, недостача/пропуск, лог событий, итог и завершение,
офлайн-очередь (IndexedDB, оптимистичный COMMIT, backoff 1/3/10/30 с), кэш чтений,
индикаторы сети и экран «требует внимания».
Далее — Playwright e2e, полировка под 480×800, сборка debug-APK, финальный README (шаг 8).