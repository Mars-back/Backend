FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

COPY server.js ./
COPY src ./src

ENV PORT=8080

EXPOSE 8080

USER node

CMD ["node", "server.js"]
