#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: activate-release.sh /tmp/ironbound-deploy-<release-id>" >&2
  exit 1
fi

stage=$1
if [[ ! ${stage} =~ ^/tmp/ironbound-deploy-[0-9]{14}-[0-9]+$ ]]; then
  echo "Unsafe staging path: ${stage}" >&2
  exit 1
fi

cleanup() {
  rm -rf -- "${stage}"
}
trap cleanup EXIT

bundle=${stage}/server.cjs
nginx_candidate=${stage}/nginx-heroes-server.conf
nginx_active=/etc/nginx/snippets/ironbound-server.conf
nginx_previous=${stage}/ironbound-server.conf.previous

for required_file in "${bundle}" "${nginx_candidate}"; do
  if [[ ! -f ${required_file} ]]; then
    echo "Remote deployment file was not found: ${required_file}" >&2
    exit 1
  fi
done

had_previous_nginx=false
if [[ -f ${nginx_active} ]]; then
  sudo cp -a "${nginx_active}" "${nginx_previous}"
  had_previous_nginx=true
fi

sudo install -o root -g root -m 0644 "${nginx_candidate}" "${nginx_active}"
if ! sudo nginx -t; then
  if [[ ${had_previous_nginx} == true ]]; then
    sudo install -o root -g root -m 0644 "${nginx_previous}" "${nginx_active}"
  else
    sudo rm -f -- "${nginx_active}"
  fi
  exit 1
fi

sudo install -o root -g root -m 0644 "${bundle}" /opt/ironbound-server/server.cjs
sudo systemctl restart ironbound-server.service

attempt=1
until curl --fail --silent http://127.0.0.1:8787/health >/dev/null; do
  if (( attempt >= 30 )); then
    sudo systemctl --no-pager --full status ironbound-server.service || true
    sudo journalctl -u ironbound-server.service -n 50 --no-pager || true
    exit 1
  fi
  ((attempt += 1))
  sleep 1
done

sudo systemctl reload nginx.service
sudo systemctl --no-pager --full status ironbound-server.service
curl --fail --silent --show-error http://127.0.0.1:8787/health
echo
