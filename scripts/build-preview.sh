#!/usr/bin/env bash
# Builds the preview Worker (waterloo-labs-preview, preview.waterloo.app).
# Cloudflare Workers Builds runs this on every push to the preview branch, then
# deploys with: npx wrangler deploy --config wrangler.preview.jsonc
# The settings below are public build-time values; keep them in step with
# wrangler.preview.jsonc. The anon key comes from a Workers Builds build secret.
set -euo pipefail

if [ -z "${NEXT_PUBLIC_SUPABASE_ANON_KEY:-}" ]; then
  echo "build-preview: NEXT_PUBLIC_SUPABASE_ANON_KEY is not set; add it as a build secret." >&2
  exit 1
fi

export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_SITE_URL=https://preview.waterloo.app
export NEXT_PUBLIC_APP_URL=https://preview.waterloo.app
export NEXT_PUBLIC_IS_PREVIEW=1
export NEXT_PUBLIC_SUPABASE_URL=https://auth.waterloo.app
export NEXT_PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAAHGV5UVI5Zp1_DLN
# Unreachable on purpose: generate-content skips its Postgres reads when the
# connection fails, so the build never reads production. At runtime the Worker
# uses Hyperdrive.
export DATABASE_URL=postgresql://localhost:1/unused
export DIRECT_URL=postgresql://localhost:1/unused

# next.config.ts stamps asset URLs with dpl=<release>. Builds started from a
# deploy hook or by hand get the branch name in WORKERS_CI_COMMIT_SHA, so take
# the commit from the clone instead; push builds already carry a full SHA.
if [ -z "${WATERLOO_RELEASE:-}" ] && ! [[ "${WORKERS_CI_COMMIT_SHA:-}" =~ ^[0-9a-f]{40}$ ]]; then
  if release="$(git rev-parse HEAD 2>/dev/null)"; then
    export WATERLOO_RELEASE="$release"
  else
    echo "build-preview: no commit SHA available; assets carry dpl=${WORKERS_CI_COMMIT_SHA:-none}." >&2
  fi
fi

pnpm exec opennextjs-cloudflare build --config wrangler.preview.jsonc
# The flag lets a Node 22 older than 22.18 import the TypeScript draft settings.
node --experimental-strip-types scripts/preview-draft-docs.mjs
