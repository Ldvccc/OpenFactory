# Marketing site (landing, sign-in, docs, team). The web app serves it on http://localhost:3000
# (Next.js multi-zones, see front-viz/next.config.ts); it listens on 3002 inside the compose network.
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx next build

FROM node:24-slim AS runtime
WORKDIR /app
# /api/live reads TWIN_API_URL on every request; sign-ups are written to /app/.data (a volume in compose).
ARG TWIN_API_URL=http://twin:8000
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TWIN_API_URL=$TWIN_API_URL
COPY --from=build --chown=node:node /app ./
RUN mkdir -p /app/.data && chown node:node /app/.data
USER node
EXPOSE 3002
CMD ["npx", "next", "start", "-p", "3002", "-H", "0.0.0.0"]
