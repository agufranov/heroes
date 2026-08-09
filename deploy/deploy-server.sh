#!/usr/bin/env bash
set -Eeuo pipefail

server=${1:-user@denizoglu.online}
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repository_root=$(cd -- "${script_dir}/.." && pwd)
artifact=${repository_root}/apps/server/dist/server.cjs
nginx_config=${script_dir}/server/nginx-heroes-server.conf
activation_script=${script_dir}/server/activate-release.sh
release_id=$(date -u +%Y%m%d%H%M%S)-$$
remote_stage=/tmp/ironbound-deploy-${release_id}

for command_name in node npm ssh scp curl; do
  if ! command -v "${command_name}" >/dev/null 2>&1; then
    echo "Required command is missing: ${command_name}" >&2
    exit 1
  fi
done

cd -- "${repository_root}"
npm run check -w @ironbound/server
npm run build -w @ironbound/server

for required_file in "${artifact}" "${nginx_config}" "${activation_script}"; do
  if [[ ! -f ${required_file} ]]; then
    echo "Deployment file was not found: ${required_file}" >&2
    exit 1
  fi
done

ssh "${server}" "mkdir -m 700 '${remote_stage}'"
scp "${artifact}" "${nginx_config}" "${activation_script}" "${server}:${remote_stage}/"
ssh -t "${server}" "bash '${remote_stage}/activate-release.sh' '${remote_stage}'"

public_health=$(curl --fail --silent --show-error --max-time 15 \
  https://denizoglu.online/heroes-backend/health)

if [[ ${public_health} != *'"ok":true'* ]]; then
  echo "Public health-check returned an unexpected response: ${public_health}" >&2
  exit 1
fi

echo
echo "Ironbound server deployed successfully:"
echo "https://denizoglu.online/heroes-backend/health"
