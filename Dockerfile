# Ultra-light Production Runtime (binaries & frontend pre-built in GitHub Actions)
FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata curl wget && \
    mkdir -p /app/data

COPY bin/mkcosmetics /app/mkcosmetics
COPY dist /app/dist

RUN chmod +x /app/mkcosmetics

ENV PORT=3001 \
    DB_PATH=/app/data/mkcosmetics.db \
    STATIC_DIR=/app/dist \
    TELEGRAM_CHANNEL=mkcosmetkor

EXPOSE 3001

CMD ["/app/mkcosmetics"]
