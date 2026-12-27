from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from sqlalchemy import select, func
from .models import *
from .services import inventory_rows, record, order_detail

def dashboard(db, days=90, warehouse_id=None):
    today = date.today()
    start = today - timedelta(days=days-1)
    rows = inventory_rows(db, warehouse_id)
    current = sum(r["value"] for r in rows)
    products = {r["id"] for r in rows} if warehouse_id else set(db.scalars(select(Product.id)))
    counts = {"Healthy": 0, "Low stock": 0, "Out of stock": 0}
    categories = defaultdict(float)
    for r in rows:
        counts[r["status"]] += 1
        categories[r["category_name"]] += r["value"]
    q = select(func.date(Movement.occurred_at), Movement.kind, func.sum(Movement.quantity),
               func.sum(Movement.quantity * Product.cost)).join(Product, Movement.product_id == Product.id).where(Movement.occurred_at >= datetime.combine(start, datetime.min.time(), timezone.utc)).group_by(func.date(Movement.occurred_at), Movement.kind)
    if warehouse_id:
        q = q.where(Movement.warehouse_id == warehouse_id)
    changes, consumption = defaultdict(float), defaultdict(int)
    for day, kind, qty, value in db.execute(q):
        day = date.fromisoformat(day) if isinstance(day, str) else day
        changes[day] += float(value or 0)
        if kind == "consumption":
            consumption[day] += abs(int(qty))
    values = {}
    running = current
    for i in range(days-1, -1, -1):
        d = start + timedelta(days=i)
        values[d] = max(0, round(running, 2))
        running -= changes[d]
    bucket = 1 if days <= 30 else 7 if days <= 90 else 30
    series = []
    for i in range(0, days, bucket):
        end = start + timedelta(days=min(days-1, i+bucket-1))
        segment = [start + timedelta(days=j) for j in range(i, min(days, i+bucket))]
        series.append({"date": end.isoformat(), "value": values[end], "consumption": sum(consumption[d] for d in segment)})
    orders = db.scalars(select(PurchaseOrder).order_by(PurchaseOrder.created_at.desc()).limit(6)).all()
    pending = db.scalar(select(func.count()).select_from(PurchaseOrder).where(PurchaseOrder.status == "Pending Approval")) or 0
    wh_count = db.scalar(select(func.count()).select_from(Warehouse)) or 0
    if warehouse_id:
        wh_count = int(db.get(Warehouse, warehouse_id) is not None)
    fq = select(func.coalesce(func.sum(Forecast.demand), 0)).where(Forecast.day > today, Forecast.day <= today+timedelta(days=30))
    if warehouse_id: fq = fq.where(Forecast.warehouse_id == warehouse_id)
    forecast = db.scalar(fq) or 0
    cutoff = datetime.combine(today-timedelta(days=29), datetime.min.time(), timezone.utc)
    cq = select(func.coalesce(func.sum(-Movement.quantity),0), func.coalesce(func.sum(-Movement.quantity*Product.cost),0)).join(Product, Movement.product_id==Product.id).where(Movement.kind=="consumption", Movement.occurred_at>=cutoff)
    aq = select(Movement.product_id, Movement.warehouse_id).distinct().where(Movement.kind=="consumption", Movement.occurred_at>=datetime.combine(today-timedelta(days=89),datetime.min.time(),timezone.utc))
    if warehouse_id:
        cq = cq.where(Movement.warehouse_id==warehouse_id)
        aq = aq.where(Movement.warehouse_id==warehouse_id)
    consumed, cost_consumed = db.execute(cq).one()
    active = set(db.execute(aq).all())
    dead = sum(1 for r in rows if r["quantity"]>0 and (r["id"],r["warehouse_id"]) not in active)
    opening = current - sum(v for d,v in changes.items() if d >= today-timedelta(days=29))
    average_value = (current + max(0,opening))/2
    turnover = float(cost_consumed)/average_value if average_value else 0
    watch = sorted((r for r in rows if r["status"] != "Healthy"), key=lambda r: (r["quantity"], r["name"]))[:8]
    synthetic = db.scalar(select(Audit.id).where(Audit.entity == "workspace", Audit.entity_id == "demo").limit(1)) is not None
    return {"synthetic": synthetic, "kpis": {"products": len(products), "value": round(current,2), "warehouses": wh_count,
        "low": counts["Low stock"], "out": counts["Out of stock"], "pending": pending,
        "consumption_30d": int(consumed), "forecast_30d": round(float(forecast)), "dead_stock":dead, "turnover_30d":round(turnover,2)},
        "series": series, "health": counts, "categories": [{"name": k, "value": round(v,2)} for k,v in sorted(categories.items(), key=lambda x:-x[1])],
        "watchlist": watch, "orders": [order_detail(db, p) for p in orders]}

def movement_rows(db, limit=200, product_id=None, warehouse_id=None):
    q = select(Movement, Product.name, Warehouse.name).join(Product, Movement.product_id == Product.id).join(Warehouse, Movement.warehouse_id == Warehouse.id)
    if product_id:
        q = q.where(Movement.product_id == product_id)
    if warehouse_id:
        q = q.where(Movement.warehouse_id == warehouse_id)
    return [{**record(m), "product_name": p, "warehouse_name": w} for m,p,w in db.execute(q.order_by(Movement.occurred_at.desc()).limit(limit))]

def report(db, kind, warehouse_id=None, start=None, end=None, category_id=None):
    rows = inventory_rows(db, warehouse_id)
    if category_id:
        rows = [r for r in rows if r["category_id"] == category_id]
    if kind == "valuation":
        return [{"SKU":r["sku"], "Product":r["name"], "Category":r["category_name"], "Warehouse":r["warehouse_name"], "Quantity":r["quantity"], "Unit cost":r["cost"], "Value":r["value"]} for r in rows]
    if kind == "dead-stock":
        cutoff = datetime.now(timezone.utc) - timedelta(days=90)
        active = set(db.execute(select(Movement.product_id, Movement.warehouse_id).distinct().where(Movement.kind == "consumption", Movement.occurred_at >= cutoff)).all())
        return [{"SKU":r["sku"], "Product":r["name"], "Warehouse":r["warehouse_name"], "Quantity":r["quantity"], "Value":r["value"]} for r in rows if r["quantity"] and (r["id"],r["warehouse_id"]) not in active]
    if kind == "movements" or kind == "consumption":
        q = select(Movement, Product.name, Warehouse.name).join(Product, Movement.product_id == Product.id).join(Warehouse, Movement.warehouse_id == Warehouse.id)
        if warehouse_id: q = q.where(Movement.warehouse_id == warehouse_id)
        if category_id: q = q.where(Product.category_id == category_id)
        if start: q = q.where(Movement.occurred_at >= datetime.combine(start, datetime.min.time(), timezone.utc))
        if end: q = q.where(Movement.occurred_at < datetime.combine(end+timedelta(days=1), datetime.min.time(), timezone.utc))
        if kind == "consumption": q = q.where(Movement.kind == "consumption")
        return [{"Date":m.occurred_at.isoformat(), "Product":p, "Warehouse":w, "Type":m.kind, "Quantity":m.quantity} for m,p,w in db.execute(q.order_by(Movement.occurred_at.desc()))]
    if kind == "warehouses":
        totals = defaultdict(lambda: [0,0.0])
        for r in rows:
            totals[r["warehouse_name"]][0] += r["quantity"]
            totals[r["warehouse_name"]][1] += r["value"]
        return [{"Warehouse":k, "Units":v[0], "Value":round(v[1],2)} for k,v in totals.items()]
    if kind == "suppliers":
        out = []
        for s in db.scalars(select(Supplier)).all():
            orders = db.scalars(select(PurchaseOrder).where(PurchaseOrder.supplier_id == s.id)).all()
            out.append({"Supplier":s.name, "Orders":len(orders), "Rating":s.rating, "Lead days":s.lead_days,
                        "Order value":round(sum(order_detail(db,o)["total"] for o in orders),2)})
        return out
    if kind == "orders":
        return [{"Order":p.number, "Supplier":order_detail(db,p)["supplier_name"], "Status":p.status,
                 "Expected":p.expected_date.isoformat(), "Total":order_detail(db,p)["total"]} for p in db.scalars(select(PurchaseOrder)).all()
                 if (not warehouse_id or p.warehouse_id == warehouse_id) and (not start or p.expected_date >= start) and (not end or p.expected_date <= end)]
    if kind == "forecasts":
        q = select(Forecast, Product.name, Warehouse.name).join(Product, Forecast.product_id == Product.id).join(Warehouse, Forecast.warehouse_id == Warehouse.id)
        if warehouse_id: q = q.where(Forecast.warehouse_id == warehouse_id)
        if category_id: q = q.where(Product.category_id == category_id)
        if start: q = q.where(Forecast.day >= start)
        if end: q = q.where(Forecast.day <= end)
        return [{"Date":f.day.isoformat(), "Product":p, "Warehouse":w, "Demand":round(f.demand,2), "Method":f.method} for f,p,w in db.execute(q)]
    raise ValueError("Unknown report")

