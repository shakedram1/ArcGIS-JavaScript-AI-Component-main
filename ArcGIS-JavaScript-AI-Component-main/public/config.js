// Runtime settings. In dev this stays empty and the app uses .env.local (import.meta.env).
// The Docker image overwrites this file at start from its environment (docker/web/entrypoint.sh).
window.__APP_CONFIG__ = window.__APP_CONFIG__ || {};
