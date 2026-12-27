from datetime import date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field, model_validator

class CategoryInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)

class WarehouseInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    location: str = Field(default="", max_length=200)
    capacity: int = Field(default=0, ge=0)

class SupplierInput(BaseModel):
    name: str = Field(min_length=1, max_length=140)
    contact: str = Field(default="", max_length=120)
    email: str = Field(default="", max_length=200)
    phone: str = Field(default="", max_length=50)
    address: str = Field(default="", max_length=250)
    lead_days: int = Field(default=7, ge=0, le=365)
    rating: float = Field(default=0, ge=0, le=5)

class ProductInput(BaseModel):
    sku: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    description: str = Field(default="", max_length=5000)
    category_id: str
    supplier_id: str | None = None
    unit: str = Field(default="unit", max_length=30)
    cost: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    price: Decimal = Field(ge=0, max_digits=14, decimal_places=2)
    min_stock: int = Field(default=10, ge=0)
    max_stock: int = Field(default=100, ge=1)
    reorder_point: int = Field(default=20, ge=0)
    lead_days: int = Field(default=7, ge=0, le=365)
    image_url: str = Field(default="", max_length=500)
    @model_validator(mode="after")
    def check_levels(self):
        if max(self.min_stock, self.reorder_point) > self.max_stock:
            raise ValueError("Minimum and reorder point must not exceed maximum stock")
        return self

class MovementInput(BaseModel):
    product_id: str
    warehouse_id: str
    quantity: int = Field(gt=0)
    kind: Literal["addition", "consumption", "damage", "adjustment_in", "adjustment_out"]
    reason: str = Field(min_length=1, max_length=250)

class SyncedMovementInput(MovementInput):
    client_ref: str = Field(min_length=36, max_length=36)
    expected_version: int = Field(ge=0)

class TransferInput(BaseModel):
    product_id: str
    source_id: str
    destination_id: str
    quantity: int = Field(gt=0)

class ItemInput(BaseModel):
    product_id: str
    quantity: int = Field(gt=0)
    unit_cost: Decimal = Field(ge=0, max_digits=14, decimal_places=2)

class OrderInput(BaseModel):
    supplier_id: str
    warehouse_id: str
    expected_date: date
    note: str = Field(default="", max_length=250)
    items: list[ItemInput] = Field(min_length=1, max_length=100)

class OrderAction(BaseModel):
    action: Literal["submit", "approve", "reject", "order", "cancel"]

class ReceiveInput(BaseModel):
    item_id: str
    quantity: int = Field(gt=0)

class ForecastInput(BaseModel):
    product_id: str
    warehouse_id: str
    horizon: Literal[7, 30, 90] = 30

