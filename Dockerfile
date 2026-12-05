# Jumeau numérique : moteur + CLI + interface web de test (bibliothèque standard uniquement).
FROM python:3.11-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TWIN_HOME=/data \
    TWIN_EXPORT_FILE=/app/shared/factory_state.json \
    TWIN_WEB_HOST=0.0.0.0 \
    TWIN_WEB_PORT=8000 \
    TWIN_MODBUS_PORT=5020 \
    TWIN_ARCHIVE_AUTO=1
WORKDIR /app/backend
RUN useradd --create-home --uid 1000 twin \
 && mkdir -p /data /app/shared \
 && chown twin:twin /data /app/shared
COPY --chown=twin:twin backend/twin ./twin

# Étape facultative : docker build --target test .
FROM base AS test
RUN pip install --no-cache-dir pytest==9.2.0
COPY --chown=twin:twin backend/tests ./tests
COPY --chown=twin:twin openclaw /app/openclaw
COPY --chown=twin:twin shared/schema /app/shared/schema
COPY --chown=twin:twin shared/factory_state.example.json /app/shared/factory_state.example.json
USER twin
RUN python -m pytest -q -p no:cacheprovider tests

FROM base AS runtime
USER twin
EXPOSE 8000 5020
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=2)"
ENTRYPOINT ["python", "-m", "twin"]
CMD ["web", "--live"]
