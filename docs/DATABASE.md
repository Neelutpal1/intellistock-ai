# Database

SQLAlchemy maps UUID strings to relational records. Monetary values use fixed-precision decimals. Inventory is unique for each product and warehouse pair. Product SKUs and warehouse, supplier and category names are unique.

## Entity relationships

```mermaid
erDiagram
  CATEGORIES ||--o{ PRODUCTS : categorizes
  SUPPLIERS ||--o{ PRODUCTS : supplies
  PRODUCTS ||--o{ WAREHOUSE_INVENTORY : stocked
  WAREHOUSES ||--o{ WAREHOUSE_INVENTORY : stores
  PRODUCTS ||--o{ STOCK_MOVEMENTS : moves
  WAREHOUSES ||--o{ STOCK_MOVEMENTS : records
  PRODUCTS ||--o{ STOCK_TRANSFERS : transfers
  SUPPLIERS ||--o{ PURCHASE_ORDERS : supplies
  WAREHOUSES ||--o{ PURCHASE_ORDERS : receives
  PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_ITEMS : contains
  PRODUCTS ||--o{ PURCHASE_ORDER_ITEMS : ordered
  PURCHASE_ORDER_ITEMS ||--o{ GOODS_RECEIPTS : received
  WAREHOUSES ||--o{ PURCHASE_REQUESTS : requests
  PURCHASE_REQUESTS ||--|{ PURCHASE_REQUEST_ITEMS : contains
  PRODUCTS ||--o{ PURCHASE_REQUEST_ITEMS : requested
  PURCHASE_ORDERS o|--o{ PURCHASE_REQUESTS : converted
  ANOMALY_ALERTS ||--o{ NOTIFICATION_DELIVERIES : delivers
  PRODUCTS ||--o{ DEMAND_FORECASTS : predicts
  WAREHOUSES ||--o{ DEMAND_FORECASTS : predicts
  PRODUCTS ||--o{ MODEL_METRICS : evaluates
  PRODUCTS ||--o{ ANOMALY_ALERTS : signals
```

## Tables

Stock movements contain signed quantities and a reason. Transfers reference paired movements. Purchase order items retain ordered quantities, received quantities and unit costs. Forecasts store one prediction per day and product location. Model metrics retain chronological validation results. Alerts store explanations and read state. Audit logs record changes used by the workspace refresh mechanism.

Purchase requests retain their requested items and the resulting order reference. Notification settings store workspace delivery preferences. Delivery records track attempts per alert and channel. Queued movements carry a client reference to support repeat synchronization.

## Migrations

Run `alembic upgrade head` from `backend` to apply the current schema. The initial revision supports SQLite and PostgreSQL.

