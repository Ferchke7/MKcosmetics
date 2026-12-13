# Stage 1: Build Frontend (Bun + Vite)
FROM oven/bun:alpine AS frontend-builder
WORKDIR /app
COPY package*.json bun.lock* ./
RUN bun install --frozen-lockfile || bun install
COPY . .
RUN bun run build

# Stage 2: Build Backend (Go)
FROM golang:alpine AS backend-builder
WORKDIR /app
ENV GOTOOLCHAIN=auto \
    GOPROXY=https://goproxy.io,https://goproxy.cn,direct \
    GOSUMDB=off \
    CGO_ENABLED=0

COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN GOOS=linux go build -ldflags="-s -w" -o /app/bin/mkcosmetics ./server/cmd/server

# Stage 3: Production Runtime (Ultra-light Alpine)
FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata curl wget && \
    mkdir -p /app/data

COPY --from=backend-builder /app/bin/mkcosmetics /app/mkcosmetics
COPY --from=frontend-builder /app/dist /app/dist

ENV PORT=3001 \
    DB_PATH=/app/data/mkcosmetics.db \
    STATIC_DIR=/app/dist \
    TELEGRAM_CHANNEL=mkcosmetkor

EXPOSE 3001

CMD ["/app/mkcosmetics"]
