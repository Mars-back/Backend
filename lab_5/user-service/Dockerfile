FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

COPY server.js ./
COPY src ./src
COPY scripts ./scripts

ENV PORT=8080

EXPOSE 8080

USER node

CMD ["sh", "-c", "npm run db:migrate && exec node server.js"]
