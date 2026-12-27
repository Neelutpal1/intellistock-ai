# Development

## Layout

- `backend/app` contains the API, database models, business services and forecasting
- `backend/migrations` contains Alembic revisions
- `backend/tests` contains isolated workflow tests
- `frontend/app` contains Next.js routes and global styles
- `frontend/components` contains workspace screens and reusable controls
- `frontend/tests` contains Playwright browser tests

## Tests

Run `python -m pytest -q` from `backend` in the project environment. Tests use an in-memory SQLite database. They cover stock balances, transfer rollback, order transitions, receipts, validation, forecasting, reports and the assistant.

From `frontend`, run `npm run typecheck`, `npm run build` and `npx playwright test`. Browser tests need the seeded local application running. Screenshots can be regenerated with `node scripts/capture.cjs`.

## Configuration

`DATABASE_URL` selects PostgreSQL. Without it, the backend uses a SQLite file in `backend`. `REDIS_URL` selects the Celery broker and result backend. `API_INTERNAL_URL` sets the Next.js rewrite destination at build time. The default is `http://127.0.0.1:8000`.

## Mobile installation

Open the workspace in a supported browser. On Android, use the browser install option. On iPhone, use Share and Add to Home Screen. The service worker caches the application shell. Live data and changes require a connection. Barcode scanning uses the browser camera when BarcodeDetector is available and offers manual SKU entry otherwise.

## Troubleshooting

If the interface cannot load data, confirm that the backend is running and that the frontend API destination matches it. If tables are missing, run the migration command. If the workspace is empty, run the seed command against the intended local database. Browser tests require a running seeded workspace.

