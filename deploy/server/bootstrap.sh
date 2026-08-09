#!/usr/bin/env bash
set -Eeuo pipefail

if [[ ${EUID} -ne 0 ]]; then
  echo "Запустите через sudo: sudo bash bootstrap.sh https://GITHUB_USER.github.io" >&2
  exit 1
fi

if [[ $# -ne 1 ]]; then
  echo "Укажите origin клиента без пути, например https://GITHUB_USER.github.io" >&2
  exit 1
fi

allowed_origins=$1
if [[ ! ${allowed_origins} =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?(,https://[A-Za-z0-9.-]+(:[0-9]+)?)*$ ]]; then
  echo "Некорректный ALLOWED_ORIGINS: ${allowed_origins}" >&2
  exit 1
fi
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

for required_file in ironbound-server.service ironbound-server.env.example nginx-heroes-server.conf; do
  if [[ ! -f ${script_dir}/${required_file} ]]; then
    echo "Не найден ${script_dir}/${required_file}" >&2
    exit 1
  fi
done

node_major=0
if [[ -x /usr/bin/node ]]; then
  node_major=$(/usr/bin/node --version | sed -E 's/^v([0-9]+).*/\1/')
fi

if (( node_major < 22 )); then
  if ! command -v apt-get >/dev/null 2>&1; then
    echo "Нужен Node.js 22+. Автоустановка поддерживает только Debian/Ubuntu." >&2
    exit 1
  fi
  apt-get update
  apt-get install -y ca-certificates curl
  setup_script=$(mktemp)
  curl -fsSL https://deb.nodesource.com/setup_22.x -o "${setup_script}"
  bash "${setup_script}"
  rm -f -- "${setup_script}"
  apt-get install -y nodejs
fi

if ! command -v nginx >/dev/null 2>&1; then
  echo "nginx не найден. Установите его до запуска bootstrap." >&2
  exit 1
fi

if ! id ironbound >/dev/null 2>&1; then
  useradd --system --home-dir /opt/ironbound-server --shell /usr/sbin/nologin ironbound
fi

install -d -o root -g root -m 0755 /opt/ironbound-server
install -m 0644 "${script_dir}/ironbound-server.service" /etc/systemd/system/ironbound-server.service
install -d -m 0755 /etc/nginx/snippets
install -m 0644 "${script_dir}/nginx-heroes-server.conf" /etc/nginx/snippets/ironbound-server.conf

if [[ ! -e /etc/ironbound-server.env ]]; then
  {
    printf 'PORT=8787\n'
    printf 'HOST=127.0.0.1\n'
    printf 'ALLOWED_ORIGINS=%s\n' "${allowed_origins}"
  } > /etc/ironbound-server.env
  chmod 0600 /etc/ironbound-server.env
else
  echo "/etc/ironbound-server.env уже существует и оставлен без изменений."
fi

systemctl daemon-reload
systemctl enable ironbound-server.service

cat <<'EOF'
Bootstrap завершён. Теперь:
1. Добавьте в HTTPS server-блок denizoglu.online строку:
   include /etc/nginx/snippets/ironbound-server.conf;
2. Выполните: sudo nginx -t && sudo systemctl reload nginx
3. Из Git Bash на рабочей машине запустите: bash deploy/deploy-server.sh
EOF
