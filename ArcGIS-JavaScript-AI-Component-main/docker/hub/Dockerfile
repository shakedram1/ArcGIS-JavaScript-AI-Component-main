# The MCP hub (hub/server.ts), bundled into one file so the runtime image needs no node_modules.
# Build from the app folder (the one with package.json):
#   docker build -f docker/hub/Dockerfile -t arcgis-assistant-hub .

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY hub hub
RUN npx esbuild hub/server.ts --bundle --platform=node --target=node22 --format=cjs --outfile=out/server.cjs

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/out/server.cjs ./server.cjs
COPY docker/hub/hub.config.json /config/mcp-hub.config.json
RUN chown -R node:node /config
USER node

# MCP_HUB_CONFIG         config file; mount your own over it, or a writable volume to keep UI edits
# MCP_HUB_READ_ONLY      "true" refuses adding/editing/deleting servers through the REST API
# MCP_HUB_CORS_ORIGINS   comma-separated browser origins (the web container proxies, so usually unset)
# Values in the config may use ${VAR} / ${VAR:-default}; they are filled in from this environment.
ENV MCP_HUB_HOST=0.0.0.0 \
    MCP_HUB_PORT=8808 \
    MCP_HUB_CONFIG=/config/mcp-hub.config.json \
    MCP_HUB_READ_ONLY=true
EXPOSE 8808
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${MCP_HUB_PORT}/health" >/dev/null || exit 1
CMD ["node", "server.cjs"]
