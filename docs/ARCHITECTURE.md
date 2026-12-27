# Architecture

## Application boundaries

The Next.js interface lives in `frontend`. Its workspace shell handles navigation, theme preferences, polling and shared directory data. Each module loads its own API data. Requests go through the Next.js rewrite at `/api`.

The FastAPI application lives in `backend/app`. Pydantic models validate business inputs, SQLAlchemy models represent persisted records, and service functions coordinate stock and procurement changes. Alembic migrations define the database schema.

## Transactions

Stock movements update the warehouse balance and create a movement record in the same transaction. Transfers create paired movements in a single transaction. Goods receipts update the order item, warehouse balance and order status together. Inventory rows use a version column to detect conflicting updates.

## Analytics

Dashboard series are derived from recorded stock movements and current purchase costs. Historical valuation uses current unit costs, so it is an estimate when costs change. Reports query the same database. Forecast generation stores predictions and measured validation errors.

## Cross-device updates

The browser checks the latest audit timestamp every 12 seconds. When it changes, the workspace reloads its data. This is near-real-time polling and requires a connection.

## Scope

This demonstration uses one shared workspace. User accounts, role permissions and organization isolation are absent. Public deployment is incomplete.

