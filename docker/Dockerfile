# Stage 1: build the SPA
FROM node:24-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: the service, serving the built SPA
FROM python:3.12-slim AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /usr/local/bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/app/.venv \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked --no-dev --no-install-project

COPY service/ ./service/
COPY --from=frontend /build/dist ./static

RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin app
USER app

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH=/app/service \
    STATIC_DIR=/app/static \
    PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen('http://localhost:%s/healthz' % os.environ['PORT'], timeout=3)"]

# Cloud Run sets PORT. The shell form is needed to expand it.
CMD ["sh", "-c", "exec uvicorn hs_discover_api.main:create_app --factory --host 0.0.0.0 --port ${PORT}"]
