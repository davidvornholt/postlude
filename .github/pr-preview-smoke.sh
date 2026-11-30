#!/usr/bin/env bash
# Runs the image the way prod-2 does (personal-infra's
# infra/modules/pr-previews/default.nix): migrations and the sample-data seed
# twice, because every redeploy runs them again, then the app under the
# preview UID with a read-only root and the host's limits, until its health
# check answers.
set -euo pipefail

: "${PR_PREVIEW_APP_IMAGE:?}" "${PR_PREVIEW_DATABASE_URL:?}" "${PR_PREVIEW_URL:?}"

# The host's first preview UID and GID. The host overrides the image's user,
# so this also checks that every runtime file is readable by any UID.
preview_user=200000:200000
# The port and memory limit prod-2 gives Postlude's previews.
port=3000
memory=768m

# Production runs the image's own user, so the image must keep declaring it.
test "$(docker image inspect "$PR_PREVIEW_APP_IMAGE" --format '{{.Config.User}}')" = app

# The host gives each preview an ordinary login role that owns its database
# and can't create roles, under its server's timeouts, and creates the NOLOGIN
# role the migrations grant privileges to. The admin URL is used only to set
# that up.
[[ "$PR_PREVIEW_DATABASE_URL" =~ ^postgresql://[^@/]+@([^/]+)/ ]]
database_address=${BASH_REMATCH[1]}
owner=pr_preview_0
database_url="postgresql://$owner:$owner@$database_address/$owner"
psql "$PR_PREVIEW_DATABASE_URL" --quiet --set ON_ERROR_STOP=1 <<SQL
CREATE ROLE $owner LOGIN PASSWORD '$owner' CONNECTION LIMIT 8;
ALTER ROLE $owner SET statement_timeout = '60s';
ALTER ROLE $owner SET idle_in_transaction_session_timeout = '60s';
CREATE DATABASE $owner OWNER $owner;
CREATE ROLE postlude_agent NOLOGIN;
SQL

# Prod-2 migrates in the app image, offline against a socket; here the
# container reaches the scratch database on the runner's loopback instead.
run_in_image() {
  local seconds=$1
  shift
  timeout --kill-after=15s "$seconds" \
    docker run --rm --network host --user "$preview_user" \
    --read-only --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m \
    --cap-drop ALL --security-opt no-new-privileges \
    --memory 384m --cpus 0.5 --pids-limit 128 --no-healthcheck \
    --env HOME=/tmp --env DATABASE_URL="$database_url" \
    "$PR_PREVIEW_APP_IMAGE" "$@"
}

# Each deploy migrates and then seeds, so the second migration meets seeded
# rows. The deadlines are prod-2's.
for _ in 1 2; do
  run_in_image 300s bun run db:migrate:deploy
  run_in_image 120s bun run db:seed:preview
done

# The app runs on its own bridge network like a preview, which also lets it
# take the host's IPv6 sysctl. The scratch database listens on every runner
# interface, so the app reaches it through the bridge gateway.
app_database_url=${database_url/@127.0.0.1:/@host.docker.internal:}
env_file=$(mktemp)
container=postlude-pr-preview-smoke
trap 'docker rm --force "$container" >/dev/null 2>&1 || true; rm -f "$env_file"' EXIT
cat >"$env_file" <<ENV
DATABASE_URL=$app_database_url
BETTER_AUTH_SECRET=0000000000000000000000000000000000000000000000000000000000000000
BETTER_AUTH_URL=$PR_PREVIEW_URL
GITHUB_CLIENT_ID=preview-inert
GITHUB_CLIENT_SECRET=preview-inert
GITHUB_ALLOWED_ACCOUNT_ID=1
JOURNAL_TIME_ZONE=Europe/Berlin
HOME=/tmp
NODE_ENV=production
PORT=$port
ENV

docker run --detach --name "$container" --user "$preview_user" \
  --add-host host.docker.internal:host-gateway \
  --publish "127.0.0.1::$port" \
  --read-only --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m \
  --cap-drop ALL --security-opt no-new-privileges \
  --memory "$memory" --cpus 0.75 --pids-limit 128 --no-healthcheck \
  --sysctl net.ipv6.conf.all.disable_ipv6=1 \
  --env-file "$env_file" "$PR_PREVIEW_APP_IMAGE" >/dev/null

address=$(docker port "$container" "$port/tcp" | grep -m1 '^127\.0\.0\.1:')

fail() {
  echo "::error::$1"
  docker logs "$container" || true
  exit 1
}

deadline=$((SECONDS + 60))
while :; do
  if [ "$(docker inspect "$container" --format '{{.State.Running}}')" != true ]; then
    fail "The preview app stopped before it answered its health check"
  fi
  remaining=$((deadline - SECONDS))
  if [ "$remaining" -le 0 ]; then
    fail "The preview app did not answer its health check within a minute"
  fi
  if response=$(curl --fail --silent --max-time "$((remaining < 5 ? remaining : 5))" "http://$address/api/healthz") \
    && [ "$(jq -r .status <<<"$response" 2>/dev/null)" = ok ]; then
    break
  fi
  sleep 0.25
done
