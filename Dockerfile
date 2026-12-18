# syntax=docker/dockerfile:1

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS base
WORKDIR /usr/src/app

# All dependencies, cached until package.json or the lock file changes.
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# Local development (used by compose.yaml).
FROM deps AS dev
COPY . .

FROM deps AS build
# NEXT_PUBLIC_* values are inlined at build time and are public by design.
# Never declare a secret here.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SENTRY_DSN
ENV BUILD_STANDALONE=1
COPY . .
RUN npm run build

# Production image: only the standalone server and static files.
FROM base AS final
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /usr/src/app/public ./public
COPY --from=build --chown=node:node /usr/src/app/.next/standalone ./
COPY --from=build --chown=node:node /usr/src/app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
