# Деплой Ironbound

## Сервер на denizoglu.online

Публичные адреса:

- backend status: `https://denizoglu.online/heroes-backend/`;
- health-check: `https://denizoglu.online/heroes-backend/health`;
- WebSocket: `wss://denizoglu.online/heroes-backend/ws`.

Node-процесс слушает только порт `8787`; извне к нему обращается nginx. Состояние матчей хранится в памяти, поэтому при каждом рестарте активные матчи теряются.

### Первый запуск VPS

Команды ниже рассчитаны на Debian/Ubuntu, nginx и пользователя `user@denizoglu.online`. Подставьте GitHub username в origin. Для GitHub Pages origin не содержит имя репозитория: нужен именно `https://GITHUB_USER.github.io`.

Выйдите из интерактивной SSH-сессии, если она открыта. Следующие три команды выполняются именно на локальной машине из корня проекта, где существует каталог `deploy`, а не в приглашении `user@denizoglu:~$`:

```bash
ssh user@denizoglu.online "mkdir -p /tmp/ironbound-bootstrap"
scp deploy/server/bootstrap.sh deploy/server/ironbound-server.service deploy/server/ironbound-server.env.example deploy/server/nginx-heroes-server.conf user@denizoglu.online:/tmp/ironbound-bootstrap/
ssh -t user@denizoglu.online "sudo bash /tmp/ironbound-bootstrap/bootstrap.sh https://GITHUB_USER.github.io"
```

Bootstrap устанавливает Node.js 22 при необходимости, создаёт системного пользователя и каталог приложения, регистрирует systemd unit, создаёт `/etc/ironbound-server.env` и ставит nginx snippet.

#### Если `apt update` падает с `NO_PUBKEY` Docker

Это поломка уже настроенного Docker APT-репозитория, а не Ironbound. Bootstrap останавливается, потому что при такой ошибке нельзя безопасно устанавливать пакеты. На VPS сначала найдите файл старого источника:

```bash
grep -R "download.docker.com/linux/ubuntu" /etc/apt/sources.list /etc/apt/sources.list.d/
```

Если команда показывает `/etc/apt/sources.list.d/docker.list`, временно и обратимо отключите его, затем настройте актуальный keyring и DEB822 source:

```bash
sudo mv /etc/apt/sources.list.d/docker.list /etc/apt/sources.list.d/docker.list.disabled
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release
printf 'Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: %s\nComponents: stable\nArchitectures: %s\nSigned-By: /etc/apt/keyrings/docker.asc\n' "${UBUNTU_CODENAME:-$VERSION_CODENAME}" "$(dpkg --print-architecture)" | sudo tee /etc/apt/sources.list.d/docker.sources
sudo apt update
```

Если `grep` показывает другой файл, не переносите `docker.list` вслепую: отключите или исправьте именно найденный источник. После успешного `sudo apt update` снова запустите bootstrap:

```bash
sudo bash /tmp/ironbound-bootstrap/bootstrap.sh https://GITHUB_USER.github.io
```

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

На локальной машине должны быть `node`, `npm`, `ssh`, `scp`, `curl` и Git Bash. Из корня проекта в Git Bash выполните:

```bash
bash deploy/deploy-server.sh
```

Скрипт проверяет и собирает сервер, загружает автономный `server.cjs` и nginx snippet, запускает отдельный remote activation script, перезапускает systemd unit и проверяет локальный и публичный health-check. Другой SSH endpoint передаётся первым аргументом: `bash deploy/deploy-server.sh another-user@example.com`.

Диагностика на VPS:

```bash
sudo systemctl status ironbound-server
sudo journalctl -u ironbound-server -n 100 --no-pager
curl http://127.0.0.1:8787/health
curl https://denizoglu.online/heroes-backend/health
```

## Клиент на GitHub Pages

Workflow `.github/workflows/deploy-pages.yml` автоматически:

- запускается при push в `main` или `master`, а также вручную;
- берёт правильный base path из настроек Pages, поэтому работает и для `GITHUB_USER.github.io`, и для обычного репозитория `GITHUB_USER.github.io/REPOSITORY/`;
- собирает клиент с `VITE_WS_URL=wss://denizoglu.online/heroes-backend/ws`;
- публикует `apps/web/dist` через официальный Pages artifact/deploy flow.

В этом локальном репозитории remote пока не настроен. Создайте пустой GitHub-репозиторий, затем привяжите и отправьте текущую ветку (замените placeholders):

```bash
git remote add origin https://github.com/GITHUB_USER/REPOSITORY.git
git push -u origin master
```

Если GitHub-репозиторий уже содержит коммиты, сначала аккуратно объедините истории; не используйте force push вслепую.

На GitHub откройте `Settings → Pages → Build and deployment → Source` и выберите именно `GitHub Actions`, а не `Deploy from a branch`. После следующего push workflow `Deploy web to GitHub Pages` соберёт и опубликует сайт. Ручной запуск доступен на вкладке `Actions` через `Run workflow`.

Если по адресу Pages показывается оформленный `README.md`, значит активен Jekyll-деплой из ветки. Если при этом workflow падает на `Configure GitHub Pages` с `Get Pages site failed`, переключите Source на `GitHub Actions` и перезапустите упавший workflow через `Re-run all jobs` либо сделайте новый push.

До онлайн-теста убедитесь, что `/etc/ironbound-server.env` на VPS содержит origin Pages без пути:

```dotenv
ALLOWED_ORIGINS=https://GITHUB_USER.github.io
```

После правки перезапустите сервер:

```bash
sudo systemctl restart ironbound-server
```

Проверьте в браузере страницу Pages и дважды запустите «Найти соперника» в разных вкладках. В DevTools WebSocket должен подключаться к `wss://denizoglu.online/heroes-backend/ws` без ошибки `403`.
