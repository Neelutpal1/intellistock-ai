import os
from datetime import datetime, timedelta, timezone
from celery import Celery
from sqlalchemy import select
from .db import Session
from .models import Inventory, Product, Alert, PurchaseOrder, OrderItem
from .forecast import generate
from .services import audit
from . import notifications

celery = Celery("intellistock", broker=os.getenv("REDIS_URL","redis://localhost:6379/0"),
                backend=os.getenv("REDIS_URL","redis://localhost:6379/0"))
celery.conf.beat_schedule = {
    "stock-alerts":{"task":"intellistock.stock_alerts","schedule":3600.0},
    "delivery-alerts":{"task":"intellistock.delivery_alerts","schedule":3600.0},
    "notification-delivery":{"task":"intellistock.notification_delivery","schedule":60.0}
}

@celery.task(name="intellistock.notification_delivery")
def notification_delivery():
    with Session.begin() as db:
        return notifications.dispatch(db)

@celery.task(name="intellistock.forecast")
def forecast_task(product_id, warehouse_id, horizon=30):
    with Session.begin() as db:
        method = generate(db, product_id, warehouse_id, horizon)
        audit(db, "forecast", product_id, "generated", method)
        return method

@celery.task(name="intellistock.stock_alerts")
def stock_alerts():
    count = 0
    with Session.begin() as db:
        rows = db.execute(select(Inventory, Product).join(Product, Inventory.product_id == Product.id)
                          .where(Inventory.quantity <= Product.reorder_point)).all()
        for inv,p in rows:
            recent = db.scalar(select(Alert.id).where(Alert.product_id==p.id, Alert.warehouse_id==inv.warehouse_id,
                Alert.kind=="Stock level", Alert.created_at >= datetime.now(timezone.utc)-timedelta(days=1)))
            if not recent:
                db.add(Alert(product_id=p.id, warehouse_id=inv.warehouse_id,
                    severity="Critical" if inv.quantity==0 else "Medium", kind="Stock level",
                    explanation=f"{p.name} has {inv.quantity} units, below its reorder point of {p.reorder_point}."))
                count += 1
        if count: audit(db, "notifications", "stock", "scheduled", str(count))
    return count

@celery.task(name="intellistock.delivery_alerts")
def delivery_alerts():
    from datetime import date
    count = 0
    with Session.begin() as db:
        orders = db.scalars(select(PurchaseOrder).where(PurchaseOrder.expected_date < date.today(),
            PurchaseOrder.status.in_(["Ordered","Partially Received"]))).all()
        for order in orders:
            message = f"Purchase order {order.number} is past its expected delivery date."
            existing = db.scalar(select(Alert.id).where(Alert.kind=="Delivery", Alert.explanation==message))
            item = db.scalars(select(OrderItem).where(OrderItem.order_id==order.id)).first()
            if item and not existing:
                db.add(Alert(product_id=item.product_id, warehouse_id=order.warehouse_id, severity="High",
                    kind="Delivery", explanation=message))
                count += 1
        if count: audit(db, "notifications", "delivery", "scheduled", str(count))
    return count

