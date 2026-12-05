# Écran superviseur Next.js (synoptique + backend) : un seul lien, http://localhost:3000.
# Le serveur Next relaie /api/v1 vers le jumeau (TWIN_API_URL, figé au build par next.config.ts).
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-slim AS build
WORKDIR /app
ARG TWIN_API_URL=http://twin:8000
ENV TWIN_API_URL=$TWIN_API_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx next build

FROM node:24-slim AS runtime
WORKDIR /app
# Les routes serveur (/api/human, /api/status, /api/chat) lisent TWIN_API_URL à chaque requête : il faut
# aussi la définir à l'exécution, pas seulement au build (sinon elles visent 127.0.0.1 dans le conteneur).
ARG TWIN_API_URL=http://twin:8000
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TWIN_API_URL=$TWIN_API_URL
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
