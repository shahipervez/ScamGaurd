FROM node:24-alpine AS build
WORKDIR /src
COPY packages/api-client packages/api-client
COPY web/package.json web/package-lock.json web/
RUN cd web && npm ci
COPY web web
RUN cd web && npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
COPY --from=build /src/web/build build
COPY --from=build /src/web/node_modules node_modules
COPY web/server.js web/package.json ./
USER node
EXPOSE 3000
CMD ["node", "server.js", "--production"]
