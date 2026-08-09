# Деплой Ironbound

## Сервер на denizoglu.online

Публичные адреса:

- health-check: `https://denizoglu.online/heroes-server/health`;
- WebSocket: `wss://denizoglu.online/heroes-server/ws`.

Node-процесс слушает только порт `8787`; извне к нему обращается nginx. Состояние матчей хранится в памяти, поэтому при каждом рестарте активные матчи теряются.

### Первый запуск VPS

Команды ниже рассчитаны на Debian/Ubuntu, nginx и пользователя `user@denizoglu.online`. Подставьте GitHub username в origin. Для GitHub Pages origin не содержит имя репозитория: нужен именно `https://GITHUB_USER.github.io`.

На локальной машине из корня проекта:

```powershell
ssh user@denizoglu.online "mkdir -p /tmp/ironbound-bootstrap"
scp deploy/server/bootstrap.sh deploy/server/ironbound-server.service deploy/server/ironbound-server.env.example deploy/server/nginx-heroes-server.conf user@denizoglu.online:/tmp/ironbound-bootstrap/
ssh -t user@denizoglu.online "sudo bash /tmp/ironbound-bootstrap/bootstrap.sh https://GITHUB_USER.github.io"
```

Bootstrap устанавливает Node.js 22 при необходимости, создаёт системного пользователя и каталог приложения, регистрирует systemd unit, создаёт `/etc/ironbound-server.env` и ставит nginx snippet.

Откройте действующий HTTPS `server`-блок для `denizoglu.online` и добавьте внутрь него:

```nginx
include /etc/nginx/snippets/ironbound-server.conf;
```

Проверьте и перечитайте конфигурацию:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Если нужен ещё один клиентский origin, отредактируйте `/etc/ironbound-server.env`, перечислив адреса через запятую без пробелов, затем выполните `sudo systemctl restart ironbound-server`.

### Первый и последующие деплои сервера

На локальной Windows-машине должны быть `node`, `npm`, `ssh` и `scp`. Из корня проекта выполните:

```powershell
powershell -ExecutionPolicy Bypass -File deploy/deploy-server.ps1
```

Скрипт проверяет и собирает сервер, загружает автономный `server.cjs`, перезапускает systemd unit и проверяет локальный и публичный health-check. Другой SSH endpoint можно передать через `-Server`.

Диагностика на VPS:

```bash
sudo systemctl status ironbound-server
sudo journalctl -u ironbound-server -n 100 --no-pager
curl http://127.0.0.1:8787/health
curl https://denizoglu.online/heroes-server/health
```

## Клиент на GitHub Pages

Workflow `.github/workflows/deploy-pages.yml` автоматически:

- запускается при push в `main` или `master`, а также вручную;
- берёт правильный base path из настроек Pages, поэтому работает и для `GITHUB_USER.github.io`, и для обычного репозитория `GITHUB_USER.github.io/REPOSITORY/`;
- собирает клиент с `VITE_WS_URL=wss://denizoglu.online/heroes-server/ws`;
- публикует `apps/web/dist` через официальный Pages artifact/deploy flow.

В этом локальном репозитории remote пока не настроен. Создайте пустой GitHub-репозиторий, затем привяжите и отправьте текущую ветку (замените placeholders):

```powershell
git remote add origin https://github.com/GITHUB_USER/REPOSITORY.git
git push -u origin master
```

Если GitHub-репозиторий уже содержит коммиты, сначала аккуратно объедините истории; не используйте force push вслепую.

На GitHub откройте `Settings → Pages → Build and deployment → Source` и выберите `GitHub Actions`. После следующего push workflow `Deploy web to GitHub Pages` соберёт и опубликует сайт. Ручной запуск доступен на вкладке `Actions` через `Run workflow`.

До онлайн-теста убедитесь, что `/etc/ironbound-server.env` на VPS содержит origin Pages без пути:

```dotenv
ALLOWED_ORIGINS=https://GITHUB_USER.github.io
```

После правки перезапустите сервер:

```bash
sudo systemctl restart ironbound-server
```

Проверьте в браузере страницу Pages и дважды запустите «Найти соперника» в разных вкладках. В DevTools WebSocket должен подключаться к `wss://denizoglu.online/heroes-server/ws` без ошибки `403`.
