#!/usr/bin/env bash
# The pr-preview add-on's smoke hook, configured in .github/pr-preview.json.
# It runs the image the way the preview host does: migrations and the
# sample-data seed twice, because every redeploy runs them again, then the app
# under the preview UID with a read-only root, waiting for its health check.
# The host's IPv6 sysctl is left out, because Docker refuses network sysctls
# with --network host, which the scratch database needs.
set -euo pipefail

: "${PR_PREVIEW_APP_IMAGE:?}" "${PR_PREVIEW_MIGRATION_IMAGE:?}" "${PR_PREVIEW_DATABASE_URL:?}" "${PR_PREVIEW_URL:?}"

# The host's first preview UID and GID. The host overrides the image's user,
# so this also checks that every runtime file is readable by any UID.
preview_user=200000:200000
port=3100

# Production runs the image's own user, so the image must keep declaring it.
test "$(docker image inspect "$PR_PREVIEW_APP_IMAGE" --format '{{.Config.User}}')" = app

run_in_image() {
  docker run --rm --network host --user "$preview_user" \
    --read-only --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m \
    --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 \
    --env HOME=/tmp --env DATABASE_URL="$PR_PREVIEW_DATABASE_URL" \
    "$PR_PREVIEW_MIGRATION_IMAGE" "$@"
}

for _ in 1 2; do
  run_in_image bun run db:migrate:deploy
done
for _ in 1 2; do
  run_in_image bun run db:seed:preview
done

env_file=$(mktemp)
container=postlude-pr-preview-smoke
trap 'docker rm --force "$container" >/dev/null 2>&1 || true; rm -f "$env_file"' EXIT
cat >"$env_file" <<ENV
DATABASE_URL=$PR_PREVIEW_DATABASE_URL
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

docker run --detach --name "$container" --network host --user "$preview_user" \
  --read-only --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 \
  --env-file "$env_file" "$PR_PREVIEW_APP_IMAGE" >/dev/null

response=
for _ in $(seq 1 80); do
  if response=$(curl --fail --silent --show-error "http://127.0.0.1:$port/api/healthz" 2>/dev/null); then
    break
  fi
  if [ "$(docker inspect "$container" --format '{{.State.Running}}')" != true ]; then
    break
  fi
  sleep 0.25
done
if [ "$(jq -r .status <<<"${response:-null}" 2>/dev/null)" != ok ]; then
  echo "::error::The preview app did not answer its health check"
  docker logs "$container" || true
  exit 1
fi
