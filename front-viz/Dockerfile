# Web app (Next.js), the single entry point: http://localhost:3000.
# Next relays /api/v1 to the twin and the public pages to the site (TWIN_API_URL and SITE_URL are baked
# into the rewrites at build time by next.config.ts).
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-slim AS build
WORKDIR /app
ARG TWIN_API_URL=http://twin:8000
ARG SITE_URL=http://site:3002
ENV TWIN_API_URL=$TWIN_API_URL SITE_URL=$SITE_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx next build

FROM node:24-slim AS runtime
WORKDIR /app
# Server routes (/api/human, /api/status, /api/chat) read TWIN_API_URL on every request, so it must also be
# set at runtime, not only at build time (otherwise they target 127.0.0.1 inside the container).
ARG TWIN_API_URL=http://twin:8000
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TWIN_API_URL=$TWIN_API_URL
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
