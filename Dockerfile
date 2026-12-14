# Stage 1: Build the Vite + TypeScript frontend bundle
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Serve static bundle + SQLite Leaderboard API with Node 22
FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=80
ENV HOST=0.0.0.0

COPY --from=builder /app/dist ./dist
COPY server ./server
COPY config ./config

RUN mkdir -p /app/data

EXPOSE 80

CMD ["node", "server/index.mjs"]
