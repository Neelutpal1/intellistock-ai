# IntelliStock AI

IntelliStock AI is a responsive inventory workspace for stock visibility, demand forecasting and procurement. The application connects a Next.js interface to a FastAPI service and a relational database.

[GitHub repository](https://github.com/Neelutpal1/intellistock-ai) · [Live read-only demo](https://intellistock-ai-demo.vercel.app)

## Read-only portfolio demo

The `demo/` directory contains a standalone, interactive portfolio view. It uses a snapshot exported from a disposable synthetic database and has no shared write operations. It is separate from the full-stack application below.

Serve it locally with `python -m http.server 4173 --directory demo` and open [the demo](http://127.0.0.1:4173). To regenerate the snapshot, install the backend requirements and run `python scripts/export_readonly_demo.py`. The demo can be deployed to Vercel with `demo` as the project root and the Other framework preset.

## What is included

- Inventory dashboard with valuation history, stock health, demand indicators and warehouse filters
- Product catalog, warehouse and supplier directories, stock movements and atomic transfers
- Purchase requests that convert to draft orders, followed by approval and partial or complete receipt, with downloadable PDFs
- Product-level random forest forecasts, moving-average fallback, chronological evaluation and reorder calculations
- Database-backed reports with CSV, Excel and PDF downloads
- An inventory assistant with optional OpenAI question interpretation and workspace-query fallback
- An alert inbox with browser-local preferences, responsive navigation and an installable PWA shell
- Offline inventory browsing and queued stock movements with conflict review and synchronization while the workspace is open
- Synthetic demonstration data with 120 products, three warehouses and a year of daily demand

The live Vercel site is the read-only synthetic demo. The full interactive workspace runs locally using the instructions below. Account administration, role permissions and organization isolation remain unimplemented. Optional email and mobile push delivery require provider configuration and a running worker and scheduler. Public full-stack deployment remains incomplete.

## Run locally

Requirements are Python 3.13 and Node.js 24. PostgreSQL and Redis are optional for the local SQLite demonstration.

From the repository root, create a Python environment and install the pinned packages.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Set-Location backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.seed
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, from the repository root

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open [the workspace](http://127.0.0.1:3000) or [the API documentation](http://127.0.0.1:8000/docs). The seed command creates synthetic records only when the product catalog is empty. Without the seed, the application starts with an empty workspace.

## Optional language model

Set `OPENAI_API_KEY` in the backend process environment to enable OpenAI question interpretation. `OPENAI_MODEL` can override the default model. Questions are sent to OpenAI when configured, and API usage may incur charges. The assistant answers from supported workspace queries and falls back to local interpretation when the provider is unavailable.

## Offline use

Open the production build online once to cache the workspace. Inventory browsing and stock movement entry can then work offline. Queued movements synchronize when the app is open and connectivity returns. Review conflicts on the Synchronization page. Transfers, procurement and other edits require a connection.

## Architecture

The browser uses the Next.js application, which forwards API requests to FastAPI. SQLAlchemy manages PostgreSQL or local SQLite. Celery and Redis support scheduled stock alerts and forecast jobs. A polling revision endpoint refreshes connected browsers after recorded changes.

```mermaid
flowchart LR
  Browser["Desktop or mobile PWA"] --> Next["Next.js"]
  Next --> API["FastAPI"]
  API --> DB["PostgreSQL or SQLite"]
  API --> ML["Forecasting service"]
  ML --> DB
  Beat["Celery scheduler"] --> Redis["Redis"]
  Redis --> Worker["Celery worker"]
  Worker --> DB
```

## Screenshots

![Desktop overview](docs/screenshots/desktop.png)

[Mobile overview](docs/screenshots/mobile.png)

## Verification

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q
```

```powershell
Set-Location frontend
npm run typecheck
npm run build
npx playwright test
```

The browser tests expect the seeded application running on ports 3000 and 8000. On Windows they use installed Chrome. Other platforms can install Playwright Chromium with `npx playwright install chromium`. Set `BASE_URL` or `CHROME_PATH` to override the test target or browser executable.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database and ER diagram](docs/DATABASE.md)
- [API](docs/API.md)
- [Forecasting pipeline](docs/ML_PIPELINE.md)
- [Deployment preparation](docs/DEPLOYMENT.md)
- [Development](docs/DEVELOPMENT.md)
- [Verification and remaining work](docs/STATUS.md)

## Project status

The local workflow and production frontend build can be verified with the commands above. The public source repository is linked above. No live hosting URL has been established. See [verification and remaining work](docs/STATUS.md) for the current status.

