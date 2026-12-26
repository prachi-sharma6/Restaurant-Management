FROM node:24-slim AS base
# Prisma needs OpenSSL to apply migrations.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
COPY api/package.json api/prisma.config.ts api/
COPY api/prisma api/prisma
COPY web/package.json web/
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM base
ENV NODE_ENV=production WEB_ROOT=/app/web/dist PORT=8080
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/api/package.json /app/api/prisma.config.ts ./api/
COPY --from=build /app/api/prisma ./api/prisma
COPY --from=build /app/api/dist ./api/dist
COPY --from=build /app/api/sample-photos ./api/sample-photos
COPY --from=build /app/web/package.json ./web/
COPY --from=build /app/web/dist ./web/dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s \
  CMD ["node", "-e", "fetch('http://localhost:8080/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Every start applies new migrations first. Prisma makes sure only one server does it.
CMD ["sh", "-c", "npm run db:migrate -w api && exec node api/dist/server.js"]
