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
