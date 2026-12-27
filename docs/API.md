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
| GET | /inventory/snapshot | Inventory snapshot for offline browsing |
| POST | /inventory/import | Import a CSV or Excel request body using the format query parameter |
| GET | /inventory/export/{fmt} | Export inventory as csv or xlsx |
| GET, POST | /movements | List or record movements |
| POST | /movements/sync | Apply a queued movement with its reference and expected stock version |
| GET, POST | /transfers | List or create transfers |

## Procurement and intelligence

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST | /orders | List or create draft orders |
| GET, POST | /purchase-requests | List or submit purchase requests |
| POST | /purchase-requests/{id}/convert | Convert a submitted request to a draft order |
| POST | /purchase-requests/{id}/cancel | Cancel a submitted request |
| POST | /orders/{id}/action | Submit, approve, reject, order or cancel |
| POST | /orders/{id}/receive | Record a goods receipt |
| GET | /orders/{id}/pdf | Download an order |
| GET | /forecasts | View a product and warehouse forecast |
| POST | /forecasts/generate | Generate a forecast |
| GET | /recommendations | Explain a reorder calculation |
| GET | /alerts | List alerts |
| POST | /alerts/{id}/read | Mark an alert read |
| GET, PUT | /notification-settings | View or update workspace delivery preferences |
| GET | /reports/{kind} | Preview a report |
| GET | /reports/{kind}/export/{fmt} | Export csv, xlsx or pdf |
| GET | /assistant | Answer a workspace question using the q parameter |
| GET | /assistant/provider | Show the configured question interpreter |

Inventory import expects columns named `sku`, `name`, `category`, `cost` and `price`. Optional columns include `supplier`, `min_stock`, `max_stock`, `reorder_point` and `lead_days`.

