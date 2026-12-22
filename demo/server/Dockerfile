FROM node:24-bookworm-slim AS build
WORKDIR /workspace
COPY . .
RUN npm ci --ignore-scripts
RUN npm run build -w @smartfront/core && npm run build -w @smartfront/server && npm run build -w @smartfront/backend

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY demo/server/runtime/package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /workspace/demo/server/dist/index.js ./index.js
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "index.js"]
