FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

COPY server.js ./
COPY src ./src
COPY scripts ./scripts
COPY --from=contracts auth.proto ./proto/auth.proto

ENV PORT=8080
ENV AUTH_PROTO_PATH=/app/proto/auth.proto

EXPOSE 8080

USER node

CMD ["sh", "-c", "npm run db:migrate && exec node server.js"]
