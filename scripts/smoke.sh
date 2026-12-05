#!/bin/sh
# Deployment smoke test: build the production image, start it with Postgres exactly as docker-compose.yml does,
# and check health, the homepage and its stylesheet through the running container. Throwaway secrets, throwaway volumes.
# Refuses to run if a .env exists (it would overwrite your real one). Needs docker compose v2 and openssl.
set -eu
[ ! -e .env ] || { echo ".env exists; run this in a fresh checkout" >&2; exit 1; }
trap 'docker compose down -v >/dev/null 2>&1; rm -f .env' EXIT
umask 077
cat > .env <<ENVFILE
BASE_URL=http://localhost
TRUST_PROXY=1
SESSION_SECRET=$(openssl rand -hex 32)
HCA_CLIENT_ID=smoke
HCA_CLIENT_SECRET=smoke
FILLOUT_FORM_URL=https://forms.fillout.com/t/smoke
FILLOUT_WEBHOOK_SECRET=$(openssl rand -hex 32)
DOMAIN=localhost
POSTGRES_PASSWORD=$(openssl rand -hex 16)
ENVFILE
docker compose up -d --build --wait db web      # --wait returns only when both healthchecks pass (migrations ran, /readyz is ready)
web() { docker compose exec -T web wget -qO- "http://127.0.0.1:3000$1"; }
[ "$(web /healthz)" = ok ]
[ "$(web /readyz)" = ready ]
web / | grep -q "still building"
css=$(web / | grep -o 'href="/assets/[^"]*\.css"' | head -1 | cut -d'"' -f2)
[ -n "$css" ] && web "$css" >/dev/null
docker compose restart web >/dev/null            # restart: comes back healthy with its data intact
docker compose up -d --wait web
[ "$(web /readyz)" = ready ]
echo "smoke ok"
