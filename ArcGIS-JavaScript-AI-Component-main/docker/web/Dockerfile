# The browser app: a Vite build served by nginx, which also proxies /api/mcp to the MCP hub.
# Build from the app folder (the one with package.json):
#   docker build -f docker/web/Dockerfile -t arcgis-assistant-web .
# Settings are read when the container starts (see entrypoint.sh), not baked into the build.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --chown=nginx:nginx --from=build /app/dist /usr/share/nginx/html
COPY docker/web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 docker/web/entrypoint.sh /docker-entrypoint.d/40-app-config.sh

# MCP_HUB_URL   where nginx forwards /api/mcp (the hub, e.g. http://hub:8808)
# VITE_*        app settings written to /config.js at start; see .env.example
ENV MCP_HUB_URL=http://hub:8808 \
    MCP_PROXY_TIMEOUT=300s \
    VITE_ARCGIS_PORTAL_URL=https://www.arcgis.com \
    VITE_MCP_BASE_URL=/api/mcp
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
