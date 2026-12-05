/**
 * App settings read at runtime, so one built image serves any environment.
 *
 * Order: `window.__APP_CONFIG__` (written to /config.js by the container entrypoint
 * from its environment, see docker/web/entrypoint.sh), then the build-time
 * `import.meta.env` value (.env.local in dev). Empty strings count as unset.
 */
export type RuntimeConfigKey =
  | "VITE_ARCGIS_OAUTH_APP_ID"
  | "VITE_ARCGIS_PORTAL_URL"
  | "VITE_APP_NAME"
  | "VITE_DEFAULT_WEBMAP_ID"
  | "VITE_MCP_BASE_URL"
  | "VITE_ARCGIS_MCP_BASE_URL";

declare global {
  interface Window {
    __APP_CONFIG__?: Partial<Record<RuntimeConfigKey, string>>;
  }
}

export function getConfig(key: RuntimeConfigKey): string | undefined {
  const runtime = typeof window !== "undefined" ? window.__APP_CONFIG__?.[key] : undefined;
  const value = runtime?.trim() || (import.meta.env[key] as string | undefined)?.trim();
  return value || undefined;
}
