FROM node:26-bookworm-slim AS build
WORKDIR /srv
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY . .
ARG SERVICE
RUN pnpm --filter @layaasset/${SERVICE} build

FROM node:26-bookworm-slim
WORKDIR /srv
ENV NODE_ENV=production
ARG SERVICE
ENV LAYAASSET_SERVICE=${SERVICE}
COPY --from=build --chown=node:node /srv /srv
USER node
CMD ["sh", "-c", "cd apps/$LAYAASSET_SERVICE && if [ \"$LAYAASSET_SERVICE\" = api ]; then exec node dist/main.js; else exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0; fi"]
