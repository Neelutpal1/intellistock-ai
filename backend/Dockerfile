FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["sh", "-c", "set -e; alembic upgrade head; if [ \"${DEMO_SEED:-0}\" = 1 ]; then python -m app.seed --hosted-demo; fi; exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

