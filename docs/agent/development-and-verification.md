# Разработка, проверка и грабли

## Окружение и команды

Требуется Node.js 22+.

```bash
npm install
npm run dev
npm run check
npm test
npm run build
npm run smoke:multiplayer
```

Адреса разработки:

- web: `http://localhost:5173`;
- server health: `http://localhost:8787/health`;
- WebSocket: `ws://localhost:8787/ws`.

Точечные проверки:

```bash
npm run check -w @ironbound/web
npm run check -w @ironbound/server
npm run test -w @ironbound/game
npm run build -w @ironbound/web
```

## Минимум проверки по типу изменения

- CSS/UI: web check, production build, визуальная проверка lobby и `?demo=battle` на desktop и узком viewport.
- Движок/контент: game tests + root check; при изменении баланса проверить corridor тест.
- Протокол/server: game tests, server check, `smoke:multiplayer`.
- Assets/audio: web build и убедиться, что Vite включил ожидаемые файлы в `dist/assets`.
- Горячие клавиши: проверить физические клавиши в EN и RU layout и убедиться, что input/modal их блокируют.

## Раздельный деплой

Web получает WebSocket URL во время build через `VITE_WS_URL`. Если переменная отсутствует, клиент использует `/ws` на текущем host. Для HTTPS-клиента нужен `wss://`.

Server использует `HOST` (по умолчанию `0.0.0.0`), `PORT` (по умолчанию 8787) и `ALLOWED_ORIGINS`. В production allowlist обязателен. Docker entrypoints находятся в `Dockerfile.web` и `Dockerfile.server`.

Production server на `denizoglu.online` работает как один systemd-процесс за nginx. Канонические публичные endpoints — `/heroes-backend/`, `/heroes-backend/health` и `/heroes-backend/ws`; nginx снимает prefix перед проксированием на `127.0.0.1:8787`. Старый `/heroes-server/ws` временно сохраняется для уже собранных клиентов. Первый запуск описан в `deploy/server/bootstrap.sh`, повторная выкладка из Git Bash — в `deploy/deploy-server.sh`, удалённая активация — в `deploy/server/activate-release.sh`, пользовательская инструкция — в `docs/deployment.md`. Повторный deploy обновляет и проверяет nginx snippet, а при невалидной конфигурации восстанавливает предыдущий файл. Для GitHub Pages в `ALLOWED_ORIGINS` указывается origin `https://GITHUB_USER.github.io` без пути репозитория.

GitHub Pages разворачивается workflow `.github/workflows/deploy-pages.yml` при push в `main`/`master` или вручную. Workflow получает base path из `actions/configure-pages`, передаёт его Vite через `--base`, задаёт production WebSocket `wss://denizoglu.online/heroes-backend/ws` и публикует только сгенерированный `apps/web/dist`; сам `dist` в Git не добавляется.

## Известные грабли

- PowerShell без явной UTF-8 настройки иногда показывает русский UTF-8 как mojibake. Не «исправлять кодировку» по одному такому выводу; читать через `Get-Content -Encoding utf8` или проверять файл другим инструментом.
- `apps/web/dist` генерируется Vite. Не править и не использовать старый hashed CSS/JS как источник истины.
- В sandbox Vite/esbuild иногда не может прочитать `vite.config.ts` (`Access is denied`); повтор production build с разрешённым запуском вне sandbox.
- На Ubuntu сторонний Docker APT source со старым или отсутствующим ключом (`NO_PUBKEY`) блокирует весь `apt update`, включая bootstrap Ironbound. Восстановление через актуальные `/etc/apt/keyrings/docker.asc` и `docker.sources`, а также безопасное отключение старого `docker.list`, описано в `docs/deployment.md`.
- После `systemctl restart` Node может ещё не слушать порт, хотя unit уже имеет статус `active`. Deployment health-check обязан ждать готовности с повторами и при таймауте печатать `systemctl status` и последние записи journal; одиночный немедленный `curl` даёт ложный провал.
- Не передавать многострочный activation script аргументом `ssh`: OpenSSH пересобирает remote command и может снять кавычки, что уже ломало `trap`. Загружать отдельный `activate-release.sh` и запускать его с валидированным staging path. Локальный deployment entrypoint рассчитан на Git Bash.
- Headless Chrome `--dump-dom` может зависнуть из-за активных Audio/WebSocket handles даже с `--disable-audio-output`. Не оставлять preview/Chrome процессы и временные профили; для надёжного UI smoke лучше Playwright или обычный browser session.
- Browser autoplay требует жеста пользователя; см. `assets-and-audio.md`.
- Не использовать `transition: transform` одновременно для движения, flip и bobbing на одном DOM-узле — разделять wrappers.
- Не полагаться только на React state для блокировки двойной online-команды; сохранять синхронные refs в session hook.
- В CSS `background-position` процентов спрайт-листа не равен простому отрицательному смещению кадров.

## Гигиена изменений

- Сначала искать через `rg`/`rg --files`.
- Не трогать пользовательские несвязанные изменения.
- Новые файлы и устойчивые решения отражать в тематических agent-docs.
- Перед финалом проверять отсутствие системных диалогов:

```bash
rg -n "window\.(confirm|alert|prompt)" apps/web/src
```
