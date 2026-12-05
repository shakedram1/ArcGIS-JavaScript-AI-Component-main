#!/bin/sh
# Runs from the nginx image's /docker-entrypoint.d on every start: writes the app's runtime
# settings (src/config/runtimeConfig.ts) from the container environment to /config.js.
set -eu

OUT=/usr/share/nginx/html/config.js

# JSON string escaping for values from the environment (backslash, quote, and "<" so it cannot close a script tag)
json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/</\\u003c/g' | tr -d '\n\r'
}

{
  echo "// Generated at container start from the environment; do not edit."
  echo "window.__APP_CONFIG__ = {"
  for key in VITE_ARCGIS_OAUTH_APP_ID VITE_ARCGIS_PORTAL_URL VITE_APP_NAME VITE_DEFAULT_WEBMAP_ID VITE_MCP_BASE_URL; do
    eval "value=\${$key:-}"
    printf '  "%s": "%s",\n' "$key" "$(json_escape "$value")"
  done
  echo "};"
} > "$OUT"

if [ -z "${VITE_ARCGIS_OAUTH_APP_ID:-}" ]; then
  echo "40-app-config.sh: warning: VITE_ARCGIS_OAUTH_APP_ID is not set; sign-in will not work" >&2
fi
echo "40-app-config.sh: wrote $OUT"
