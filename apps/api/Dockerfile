# One image for both processes:
#   API:    docker run <image>                      (node dist/server.js)
#   Worker: docker run <image> node dist/worker.js
# The "migrate" target applies the database migrations (deploy/docker-compose.yml).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx prisma generate && npm run build

# Applies the migrations, then exits. Needs the prisma CLI (a dev dependency).
FROM build AS migrate
CMD ["npx", "prisma", "migrate", "deploy"]

FROM build AS prod-deps
RUN npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Days ("today", dates of services) follow the owners' time zone, not UTC.
ENV TZ=Africa/Tunis
RUN apk add --no-cache tzdata
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/dist ./dist
COPY --from=prod-deps /app/prisma ./prisma
COPY --from=prod-deps /app/prisma.config.ts /app/package.json ./
# The admin website (plain files), served by the API at /admin/.
COPY admin-web ./admin-web
# Photos (listings, parts) and 3D files are written here at run time:
# mount a persistent volume on it in production.
RUN mkdir -p /app/models && chown node:node /app/models
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
