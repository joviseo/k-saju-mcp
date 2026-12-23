# ── K-Saju MCP server ────────────────────────────────────────────────────────
# Default transport: stdio (for Glama, Claude Desktop, Cursor, …)
#   docker run -i --rm k-saju-mcp
# HTTP mode (MCP Streamable HTTP at /mcp + REST at /v1/saju/*):
#   docker run --rm -p 8080:8080 k-saju-mcp node dist/http.js
# ─────────────────────────────────────────────────────────────────────────────

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY src ./src
RUN npm ci --no-audit --no-fund && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY README.md LICENSE openapi.json ./
RUN chmod +x dist/stdio.js dist/http.js
# stdio server reads MCP messages on stdin and writes on stdout (logs go to stderr)
ENTRYPOINT ["node", "dist/stdio.js"]
