set -euo pipefail

# Both the page server and Chrome must be offline, not just requests from the tab.
[[ $(ip -o link show | awk '{print $2}') == lo: ]]
ip -brief link show
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
export NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_APP_URL
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:1
export NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder
export DATABASE_URL=postgresql://127.0.0.1:1/unused DIRECT_URL=postgresql://127.0.0.1:1/unused

# A task can supply a fixture without adding a route to any deployed build.
if [[ -f scripts/browser/page.tsx ]]; then
  mkdir app/browser-check
  cp scripts/browser/page.tsx app/browser-check/page.tsx
fi
node_modules/.bin/next build
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000 &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" || true' EXIT
curl -sS --retry 10 --retry-connrefused --retry-max-time 30 -o /dev/null "$NEXT_PUBLIC_APP_URL/login"
node scripts/browser/capture.ts "$1" "$2"
