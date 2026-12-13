# Build from the repository root so the shared protocol module is included:
#   docker build -f backend/Dockerfile -t paywise-api .
FROM node:24.14-bookworm-slim
WORKDIR /app/backend
COPY --chown=node:node backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node shared /app/shared
COPY --chown=node:node backend/src ./src
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production PORT=8787 DB_PATH=/data/paywise.sqlite
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "src/index.ts"]
