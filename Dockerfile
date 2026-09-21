FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CYBER_ARENA_DB=/data/arena.sqlite3

LABEL org.opencontainers.image.title="Cyber Social Implementation Arena" \
      org.opencontainers.image.description="LLM-based interview arena for cyber social implementation skills, with an admin console for participant accounts and pre/post threat-modeling interviews." \
      org.opencontainers.image.source="https://hub.docker.com/r/koide/cyber-social-implementation-arena-server" \
      org.opencontainers.image.licenses="NONE"

WORKDIR /app

COPY README.md ./
COPY webarena ./webarena

RUN mkdir -p /data

EXPOSE 8000

CMD ["python", "-m", "webarena.server", "--host", "0.0.0.0", "--port", "8000", "--db", "/data/arena.sqlite3"]
