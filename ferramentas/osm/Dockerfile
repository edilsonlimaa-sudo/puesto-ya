# Extrator de esquinas do OSM (PY-031, arq §2.7). Só pyosmium.
FROM python:3.12-slim
# o wheel do osmium usa a libexpat do sistema, que a imagem slim não traz
RUN apt-get update \
    && apt-get install -y --no-install-recommends libexpat1 \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir "osmium>=4,<5"
WORKDIR /app
COPY esquinas.py .
ENTRYPOINT ["python", "esquinas.py"]
