"""Export a disposable synthetic database to the standalone portfolio demo."""
import json
import os
from pathlib import Path
import sys
import tempfile
from datetime import date, timedelta

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

def export():
    with tempfile.TemporaryDirectory() as folder:
        os.environ["DATABASE_URL"] = "sqlite:///" + (Path(folder) / "synthetic.db").as_posix()
        from sqlalchemy import select, func
        from app.db import Base, engine, Session
        from app import models
        from app.seed import seed
        from app.services import inventory_rows, order_detail, record
        Base.metadata.create_all(engine)
        seed(36)
        with Session() as db:
            inventory = inventory_rows(db)
            warehouses = [record(w) for w in db.scalars(select(models.Warehouse).order_by(models.Warehouse.name))]
            for warehouse in warehouses:
                wid = warehouse["id"]
                current = sum(r["value"] for r in inventory if r["warehouse_id"] == wid)
                changes = {}
                query = (select(func.date(models.Movement.occurred_at), models.Movement.kind,
                                func.sum(models.Movement.quantity),
                                func.sum(models.Movement.quantity * models.Product.cost))
                         .join(models.Product, models.Product.id == models.Movement.product_id)
                         .where(models.Movement.warehouse_id == wid)
                         .group_by(func.date(models.Movement.occurred_at), models.Movement.kind))
                for day, kind, quantity, value in db.execute(query):
                    entry = changes.setdefault(str(day), {"value": 0, "consumption": 0})
                    entry["value"] += float(value or 0)
                    if kind == "consumption":
                        entry["consumption"] += abs(int(quantity or 0))
                points = []
                for offset in range(365):
                    day = (date.today() - timedelta(days=offset)).isoformat()
                    change = changes.get(day, {"value": 0, "consumption": 0})
                    points.append({"day": day, "value": round(max(0, current), 2),
                                   "consumption": change["consumption"]})
                    current -= change["value"]
                warehouse["history"] = list(reversed(points))
            forecasts = {}
            for f in db.scalars(select(models.Forecast).order_by(models.Forecast.day)):
                forecasts.setdefault(f.product_id + ":" + f.warehouse_id, []).append(
                    {"day": f.day.isoformat(), "demand": round(f.demand, 2), "method": f.method})
            orders = [order_detail(db, o) for o in db.scalars(
                select(models.PurchaseOrder).order_by(models.PurchaseOrder.created_at.desc()))]
            alerts = [record(a) for a in db.scalars(select(models.Alert).order_by(models.Alert.created_at.desc()))]
            data = {"asOf": date.today().isoformat(), "inventory": inventory, "warehouses": warehouses,
                    "forecasts": forecasts, "orders": orders, "alerts": alerts}
        engine.dispose()
        destination = ROOT / "demo" / "data.json"
        destination.parent.mkdir(exist_ok=True)
        destination.write_text(json.dumps(data, separators=(",", ":"), default=str), encoding="utf-8")
        print(f"Exported synthetic snapshot to {destination}")

if __name__ == "__main__":
    export()
