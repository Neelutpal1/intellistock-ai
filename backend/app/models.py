from datetime import datetime, date, timezone
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import String, Text, Integer, Numeric, Date, DateTime, ForeignKey, UniqueConstraint, Index, Float, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base

def uid():
    return str(uuid4())

def now():
    return datetime.now(timezone.utc)

class Identified:
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)

class Timestamps:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

class Category(Identified, Base):
    __tablename__ = "categories"
    name: Mapped[str] = mapped_column(String(100), unique=True)

class Warehouse(Identified, Timestamps, Base):
    __tablename__ = "warehouses"
    name: Mapped[str] = mapped_column(String(120), unique=True)
    location: Mapped[str] = mapped_column(String(200), default="")
    capacity: Mapped[int] = mapped_column(Integer, default=0)

class Supplier(Identified, Timestamps, Base):
    __tablename__ = "suppliers"
    name: Mapped[str] = mapped_column(String(140), unique=True)
    contact: Mapped[str] = mapped_column(String(120), default="")
    email: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(50), default="")
    address: Mapped[str] = mapped_column(String(250), default="")
    lead_days: Mapped[int] = mapped_column(Integer, default=7)
    rating: Mapped[float] = mapped_column(Float, default=0)

class Product(Identified, Timestamps, Base):
    __tablename__ = "products"
    sku: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(180), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    category_id: Mapped[str] = mapped_column(ForeignKey("categories.id"), index=True)
    supplier_id: Mapped[str | None] = mapped_column(ForeignKey("suppliers.id"), nullable=True)
    unit: Mapped[str] = mapped_column(String(30), default="unit")
    cost: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    min_stock: Mapped[int] = mapped_column(Integer, default=10)
    max_stock: Mapped[int] = mapped_column(Integer, default=100)
    reorder_point: Mapped[int] = mapped_column(Integer, default=20)
    lead_days: Mapped[int] = mapped_column(Integer, default=7)
    image_url: Mapped[str] = mapped_column(String(500), default="")

class Inventory(Identified, Base):
    __tablename__ = "warehouse_inventory"
    __table_args__ = (UniqueConstraint("product_id", "warehouse_id"),)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), index=True)
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    version: Mapped[int] = mapped_column(Integer, default=1)
    __mapper_args__ = {"version_id_col": version}

class Transfer(Identified, Base):
    __tablename__ = "stock_transfers"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    source_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    destination_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    quantity: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Movement(Identified, Base):
    __tablename__ = "stock_movements"
    __table_args__ = (Index("ix_movements_product_date", "product_id", "occurred_at"),)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(30), index=True)
    reason: Mapped[str] = mapped_column(String(250), default="")
    reference: Mapped[str | None] = mapped_column(String(36), nullable=True)
    client_ref: Mapped[str | None] = mapped_column(String(36), unique=True, nullable=True)
    actor: Mapped[str] = mapped_column(String(100), default="Workspace")
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)

class PurchaseOrder(Identified, Timestamps, Base):
    __tablename__ = "purchase_orders"
    number: Mapped[str] = mapped_column(String(30), unique=True)
    supplier_id: Mapped[str] = mapped_column(ForeignKey("suppliers.id"))
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    status: Mapped[str] = mapped_column(String(30), default="Draft", index=True)
    expected_date: Mapped[date] = mapped_column(Date)
    note: Mapped[str] = mapped_column(String(250), default="")

class OrderItem(Identified, Base):
    __tablename__ = "purchase_order_items"
    order_id: Mapped[str] = mapped_column(ForeignKey("purchase_orders.id"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    quantity: Mapped[int] = mapped_column(Integer)
    received: Mapped[int] = mapped_column(Integer, default=0)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2))

class Receipt(Identified, Base):
    __tablename__ = "goods_receipts"
    order_id: Mapped[str] = mapped_column(ForeignKey("purchase_orders.id"))
    item_id: Mapped[str] = mapped_column(ForeignKey("purchase_order_items.id"))
    quantity: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Forecast(Identified, Base):
    __tablename__ = "demand_forecasts"
    __table_args__ = (UniqueConstraint("product_id", "warehouse_id", "day"),)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    day: Mapped[date] = mapped_column(Date)
    demand: Mapped[float] = mapped_column(Float)
    method: Mapped[str] = mapped_column(String(40))
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class ModelMetric(Identified, Base):
    __tablename__ = "model_metrics"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    method: Mapped[str] = mapped_column(String(40))
    mae: Mapped[float | None] = mapped_column(Float, nullable=True)
    rmse: Mapped[float | None] = mapped_column(Float, nullable=True)
    wape: Mapped[float | None] = mapped_column(Float, nullable=True)
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Alert(Identified, Base):
    __tablename__ = "anomaly_alerts"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    severity: Mapped[str] = mapped_column(String(20))
    explanation: Mapped[str] = mapped_column(String(300))
    kind: Mapped[str] = mapped_column(String(30))
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Audit(Identified, Base):
    __tablename__ = "audit_logs"
    entity: Mapped[str] = mapped_column(String(40))
    entity_id: Mapped[str] = mapped_column(String(36), index=True)
    action: Mapped[str] = mapped_column(String(80))
    detail: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

