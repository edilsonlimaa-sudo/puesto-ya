# Extrator de esquinas do OSM (PY-031, arq §2.7). Só pyosmium.
FROM python:3.12-slim
RUN pip install --no-cache-dir "osmium>=4,<5"
WORKDIR /app
COPY esquinas.py .
ENTRYPOINT ["python", "esquinas.py"]
