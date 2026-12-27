from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy import select, inspect, func
from fastapi import HTTPException
from .models import *

def record(obj):
    result = {}
    for col in inspect(obj).mapper.column_attrs:
        value = getattr(obj, col.key)
        if isinstance(value, (datetime, date)):
            value = value.isoformat()
        elif isinstance(value, Decimal):
            value = float(value)
        result[col.key] = value
    return result

def require(db, model, ident):
    obj = db.get(model, ident)
    if obj is None:
        raise HTTPException(404, f"{model.__name__} not found")
    return obj

def audit(db, entity, ident, action, detail=""):
    db.add(Audit(entity=entity, entity_id=ident, action=action, detail=detail[:300]))

def balance(db, product_id, warehouse_id):
    require(db, Product, product_id)
    require(db, Warehouse, warehouse_id)
    row = db.scalar(select(Inventory).where(Inventory.product_id == product_id, Inventory.warehouse_id == warehouse_id).with_for_update())
    if row is None:
        row = Inventory(product_id=product_id, warehouse_id=warehouse_id, quantity=0)
        db.add(row)
        db.flush()
    return row

def move(db, product_id, warehouse_id, delta, kind, reason, reference=None, when=None):
    row = balance(db, product_id, warehouse_id)
    if row.quantity + delta < 0:
        raise HTTPException(409, "Insufficient stock for this movement")
    row.quantity += delta
    m = Movement(product_id=product_id, warehouse_id=warehouse_id, quantity=delta, kind=kind,
                 reason=reason, reference=reference, occurred_at=when or now())
    db.add(m)
    db.flush()
    audit(db, "movement", m.id, kind, reason)
    return m

def transfer(db, data):
    if data.source_id == data.destination_id:
        raise HTTPException(422, "Choose different warehouses")
    t = Transfer(**data.model_dump())
    db.add(t)
    db.flush()
    move(db, t.product_id, t.source_id, -t.quantity, "transfer_out", "Warehouse transfer", t.id)
    move(db, t.product_id, t.destination_id, t.quantity, "transfer_in", "Warehouse transfer", t.id)
    return t

def order_detail(db, po):
    result = record(po)
    items = db.scalars(select(OrderItem).where(OrderItem.order_id == po.id)).all()
    result["items"] = [{**record(i), "product_name": require(db, Product, i.product_id).name} for i in items]
    result["total"] = float(sum((i.unit_cost * i.quantity for i in items), Decimal(0)))
    result["supplier_name"] = require(db, Supplier, po.supplier_id).name
    result["warehouse_name"] = require(db, Warehouse, po.warehouse_id).name
    return result

def create_order(db, data):
    require(db, Supplier, data.supplier_id)
    require(db, Warehouse, data.warehouse_id)
    for item in data.items:
        require(db, Product, item.product_id)
    po = PurchaseOrder(number="PO-" + uid().replace("-", "")[:10].upper(), supplier_id=data.supplier_id,
                       warehouse_id=data.warehouse_id, expected_date=data.expected_date, note=data.note)
    db.add(po)
    db.flush()
    for item in data.items:
        db.add(OrderItem(order_id=po.id, **item.model_dump()))
    audit(db, "purchase_order", po.id, "created")
    db.flush()
    return po

TRANSITIONS = {
    ("Draft", "submit"): "Pending Approval", ("Pending Approval", "approve"): "Approved",
    ("Pending Approval", "reject"): "Rejected", ("Approved", "order"): "Ordered",
    ("Draft", "cancel"): "Cancelled", ("Pending Approval", "cancel"): "Cancelled",
    ("Approved", "cancel"): "Cancelled", ("Ordered", "cancel"): "Cancelled",
}

def transition(db, po, action):
    target = TRANSITIONS.get((po.status, action))
    if not target:
        raise HTTPException(409, "This action is unavailable for the current order status")
    po.status = target
    po.updated_at = now()
    audit(db, "purchase_order", po.id, target)
    if target == "Pending Approval":
        item = db.scalars(select(OrderItem).where(OrderItem.order_id==po.id)).first()
        if item:
            db.add(Alert(product_id=item.product_id, warehouse_id=po.warehouse_id, severity="Medium",
                         kind="Approval", explanation=f"Purchase order {po.number} is awaiting approval."))
    return po

def receive(db, po, item_id, quantity):
    if po.status not in ("Ordered", "Partially Received"):
        raise HTTPException(409, "Only ordered goods can be received")
    item = require(db, OrderItem, item_id)
    if item.order_id != po.id or quantity > item.quantity - item.received:
        raise HTTPException(422, "Receipt exceeds the outstanding order quantity")
    r = Receipt(order_id=po.id, item_id=item.id, quantity=quantity)
    db.add(r)
    db.flush()
    move(db, item.product_id, po.warehouse_id, quantity, "purchase_receipt", "Goods received", r.id)
    item.received += quantity
    db.flush()
    items = db.scalars(select(OrderItem).where(OrderItem.order_id == po.id)).all()
    po.status = "Received" if all(i.received == i.quantity for i in items) else "Partially Received"
    po.updated_at = now()
    audit(db, "purchase_order", po.id, po.status, f"Received {quantity} units")
    return po

def inventory_rows(db, warehouse_id=None):
    query = select(Inventory, Product, Category, Warehouse).join(Product, Inventory.product_id == Product.id).join(Category, Product.category_id == Category.id).join(Warehouse, Inventory.warehouse_id == Warehouse.id)
    if warehouse_id:
        query = query.where(Inventory.warehouse_id == warehouse_id)
    result = []
    for inv, p, c, w in db.execute(query).all():
        status = "Out of stock" if inv.quantity == 0 else "Low stock" if inv.quantity <= p.reorder_point else "Healthy"
        result.append({**record(p), "inventory_id": inv.id, "warehouse_id": w.id, "warehouse_name": w.name,
                       "category_name": c.name, "quantity": inv.quantity, "version": inv.version,
                       "status": status, "value": float(p.cost * inv.quantity)})
    return result

def catalog_rows(db, warehouse_id=None):
    rows = inventory_rows(db, warehouse_id)
    if not warehouse_id:
        assigned = {r["id"] for r in rows}
        cats = {c.id:c.name for c in db.scalars(select(Category))}
        for p in db.scalars(select(Product)):
            if p.id not in assigned:
                rows.append({**record(p), "inventory_id":p.id, "warehouse_id":"", "warehouse_name":"Unassigned",
                    "category_name":cats.get(p.category_id,""), "quantity":0, "version":0,
                    "status":"Out of stock", "value":0})
    return rows

def recommendation(db, product_id, warehouse_id):
    p = require(db, Product, product_id)
    inv = db.scalar(select(Inventory).where(Inventory.product_id == product_id, Inventory.warehouse_id == warehouse_id))
    stock = inv.quantity if inv else 0
    forecasts = db.scalars(select(Forecast).where(Forecast.product_id == product_id, Forecast.warehouse_id == warehouse_id, Forecast.day >= date.today()).order_by(Forecast.day)).all()
    if forecasts:
        daily = sum(f.demand for f in forecasts[:30]) / min(30, len(forecasts))
        method = forecasts[0].method
    else:
        total = db.scalar(select(func.coalesce(func.sum(-Movement.quantity), 0)).where(Movement.product_id == product_id, Movement.warehouse_id == warehouse_id, Movement.kind == "consumption", Movement.occurred_at >= now() - timedelta(days=30)))
        daily = float(total) / 30
        method = "30-day average"
    incoming = db.scalar(select(func.coalesce(func.sum(OrderItem.quantity - OrderItem.received), 0)).join(PurchaseOrder, OrderItem.order_id == PurchaseOrder.id).where(OrderItem.product_id == product_id, PurchaseOrder.warehouse_id == warehouse_id, PurchaseOrder.status.in_(["Approved", "Ordered", "Partially Received"])))
    import math
    lead_demand = math.ceil(daily * p.lead_days)
    safety = p.min_stock
    point = max(p.reorder_point, lead_demand + safety)
    target = max(p.max_stock, point)
    qty = max(0, target - stock - int(incoming)) if stock + int(incoming) <= point else 0
    return {"product_id": p.id, "warehouse_id": warehouse_id, "stock": stock, "incoming": int(incoming),
            "daily_demand": round(daily, 2), "lead_days": p.lead_days, "lead_demand": lead_demand,
            "safety_stock": safety, "reorder_point": point, "target": target, "quantity": qty, "method": method}

