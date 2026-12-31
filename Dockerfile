# The website and the party server in one small container.
FROM node:26-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build && rm -rf node_modules apps/*/node_modules packages/*/node_modules && pnpm install --frozen-lockfile --prod --filter "@rackhouse/server..."
FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data TRUST_PROXY=1
COPY --from=build /app .
RUN mkdir -p /data && chown node /data
USER node
EXPOSE 8080
CMD ["node", "apps/server/src/main.ts"]
