# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml in this directory).
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
WORKDIR /app

FROM base AS build
# Native toolchain for the optional better-sqlite3 dependency (SQLite snapshot mode).
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY . .
RUN pnpm install --frozen-lockfile --filter @wompikit/integration-lab...
RUN pnpm --filter @wompikit/integration-lab... build

FROM base AS runtime
ENV NODE_ENV=production
ENV LAB_HOST=0.0.0.0
ENV LAB_REST_PORT=4010
ENV LAB_AUTH_PORT=4011
COPY --from=build /app /app
RUN chown -R node:node /app
USER node
EXPOSE 4010 4011
CMD ["node", "packages/integration-lab/dist/cli.js", "start"]
