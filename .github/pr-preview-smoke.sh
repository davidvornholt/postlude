#!/usr/bin/env bash
# Runs the image the way prod-2 does, through the pr-preview add-on's smoke
# library, with Postlude's settings from personal-infra's
# infra/hosts/prod-2/previews.nix.
set -euo pipefail

# shellcheck source=.github/pr-preview-smoke/lib.sh
source .github/pr-preview-smoke/lib.sh

# Production runs the image's own user, so the image must keep declaring it.
test "$(docker image inspect "$PR_PREVIEW_APP_IMAGE" --format '{{.Config.User}}')" = app

pr_preview_migrate_and_seed -- bun run db:migrate:deploy

pr_preview_start_app 768m \
  --env=BETTER_AUTH_SECRET=0000000000000000000000000000000000000000000000000000000000000000 \
  --env=BETTER_AUTH_URL="$PR_PREVIEW_URL" \
  --env=GITHUB_CLIENT_ID=preview-inert \
  --env=GITHUB_CLIENT_SECRET=preview-inert \
  --env=GITHUB_ALLOWED_ACCOUNT_ID=1 \
  --env=JOURNAL_TIME_ZONE=Europe/Berlin
pr_preview_wait_healthy
if [ "$(jq -r .status <<<"$pr_preview_health_response" 2>/dev/null)" != ok ]; then
  pr_preview_fail "The preview app answered /api/healthz without status ok"
fi
