# API

FastAPI provides interactive documentation at `/docs` and an OpenAPI description at `/openapi.json`. The Next.js frontend forwards requests under `/api`.

## Workspace

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /health | Application health |
| GET | /revision | Latest recorded workspace change |
| GET | /dashboard | Dashboard with days and optional warehouse_id |
| GET, POST | /categories | List or create categories |
| GET, POST | /warehouses | List or create warehouses |
| PUT | /warehouses/{id} | Update a warehouse |
| GET, POST | /suppliers | List or create suppliers |
| PUT | /suppliers/{id} | Update a supplier |

## Inventory

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | /products | List or create products |
| PUT, DELETE | /products/{id} | Update or delete an unused product |
| GET | /products/{id}/details | Product, balances and recent movements |
| GET | /inventory | Filtered, sorted, paginated stock locations |
| POST | /inventory/import | Import a CSV or Excel request body using the format query parameter |
| GET | /inventory/export/{fmt} | Export inventory as csv or xlsx |
| GET, POST | /movements | List or record movements |
| GET, POST | /transfers | List or create transfers |

## Procurement and intelligence

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | /orders | List or create draft orders |
| POST | /orders/{id}/action | Submit, approve, reject, order or cancel |
| POST | /orders/{id}/receive | Record a goods receipt |
| GET | /orders/{id}/pdf | Download an order |
| GET | /forecasts | View a product and warehouse forecast |
| POST | /forecasts/generate | Generate a forecast |
| GET | /recommendations | Explain a reorder calculation |
| GET | /alerts | List alerts |
| POST | /alerts/{id}/read | Mark an alert read |
| GET | /reports/{kind} | Preview a report |
| GET | /reports/{kind}/export/{fmt} | Export csv, xlsx or pdf |
| GET | /assistant | Answer a predefined question using the q parameter |

Inventory import expects columns named `sku`, `name`, `category`, `cost` and `price`. Optional columns include `supplier`, `min_stock`, `max_stock`, `reorder_point` and `lead_days`.

