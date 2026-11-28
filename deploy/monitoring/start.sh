#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PASSWORD_DIR=/etc/siheung-monitoring
PASSWORD_FILE="$PASSWORD_DIR/openobserve-password"
NETWORK_NAME=tourpass-monitoring
CONTAINER_NAME=tourpass-openobserve
APP_CONTAINER=siheung-tourpass
IMAGE=public.ecr.aws/zinclabs/openobserve:v1.3.0

if [ "$(uname -s)" != Linux ] || [ "$(id -u)" != 0 ]; then
  echo 'Linux Docker 서버에서 root로 실행하세요.' >&2
  exit 1
fi

install -d -m 700 "$PASSWORD_DIR"
if [ ! -s "$PASSWORD_FILE" ]; then
  (umask 077; printf 'O2!%saA1\n' "$(openssl rand -hex 20)" > "$PASSWORD_FILE")
fi
chmod 600 "$PASSWORD_FILE"
OPENOBSERVE_PASSWORD="$(cat "$PASSWORD_FILE")"

docker pull "$IMAGE"

if docker container inspect "$CONTAINER_NAME" >/dev/null 2>&1; then
  docker rm -f "$CONTAINER_NAME" >/dev/null
fi

if ! docker network inspect "$NETWORK_NAME" >/dev/null 2>&1; then
  docker network create "$NETWORK_NAME" >/dev/null
fi

docker run -d --name "$CONTAINER_NAME" --restart unless-stopped \
  --network "$NETWORK_NAME" --memory 512m --cpus 0.5 \
  -p 127.0.0.1:5080:5080 \
  -e ZO_HTTP_ADDR=0.0.0.0 \
  -e ZO_HTTP_PORT=5080 \
  -e ZO_DATA_DIR=/data \
  -e ZO_TELEMETRY=false \
  -e ZO_ROOT_USER_EMAIL="${OPENOBSERVE_USER:-admin@tourpass.local}" \
  -e ZO_ROOT_USER_PASSWORD="$OPENOBSERVE_PASSWORD" \
  -v tourpass-openobserve-data:/data \
  "$IMAGE" >/dev/null

if docker container inspect "$APP_CONTAINER" >/dev/null 2>&1; then
  docker network connect "$NETWORK_NAME" "$APP_CONTAINER" >/dev/null 2>&1 || true
fi

curl --fail --silent --show-error --retry 20 --retry-all-errors --retry-delay 2 --max-time 5 \
  http://127.0.0.1:5080/healthz >/dev/null

echo "OpenObserve 기동 완료 (SSH 터널: ssh -N -L 5080:127.0.0.1:5080 <host>)."
echo "앱 OTLP 엔드포인트: http://$CONTAINER_NAME:5080/api/default"
echo "초기 비밀번호 파일: $PASSWORD_FILE"
