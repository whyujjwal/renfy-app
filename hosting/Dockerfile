# Renfy hosted: the sign-in gateway plus the Renfy app it starts for each person.
# Build from the repo root:  docker build -f hosting/Dockerfile -t renfy-hosted .

FROM node:26-slim AS build
WORKDIR /app
# The desktop shell is not needed on a server; skip its large download.
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1 NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run hosting:build

FROM node:26-slim AS run
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    RENFY_DATA=/data \
    RENFY_APP_DIR=/app/.next/standalone \
    PORT=8080 \
    HOST=0.0.0.0
WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/.next/standalone ./.next/standalone
COPY --from=build /app/hosting ./hosting
COPY --from=build /app/courses/library ./courses/library
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node","-e","fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node","hosting/gateway.ts"]
