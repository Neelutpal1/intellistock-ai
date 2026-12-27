from datetime import date, timedelta
from typing import Literal
from fastapi import FastAPI, Depends, HTTPException, Request, Response
from sqlalchemy import select, delete, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError
from .db import session
from .models import *
from .schemas import *
from .services import *
from . import analytics, forecast
from .exports import export, read_table
from .purchase_requests import router as request_router
from . import language_model
from .notifications import router as notification_router

app = FastAPI(title="IntelliStock AI", version="1.0.0", description="Inventory, demand forecasting and procurement API")
app.include_router(request_router)
app.include_router(notification_router)

@app.exception_handler(IntegrityError)
async def integrity_error(request, exc):
    return __import__("fastapi").responses.JSONResponse(status_code=409, content={"detail":"A record with this identifier already exists or is in use."})

@app.exception_handler(StaleDataError)
async def stale_error(request, exc):
    return __import__("fastapi").responses.JSONResponse(status_code=409, content={"detail":"Stock changed concurrently. Refresh and try again."})

@app.get("/health")
def health():
    return {"status":"ok"}

@app.get("/revision")
def revision(db=Depends(session)):
    return {"revision": db.scalar(select(func.max(Audit.created_at)))}

@app.get("/dashboard")
def dashboard(days: int = 90, warehouse_id: str | None = None, db=Depends(session)):
    if days not in (30, 90, 365):
        raise HTTPException(422, "Choose a 30, 90 or 365 day range")
    return analytics.dashboard(db, days, warehouse_id)

def save_entity(db, model, data, ident=None):
    if model == Product:
        require(db, Category, data.category_id)
        if data.supplier_id: require(db, Supplier, data.supplier_id)
    obj = require(db, model, ident) if ident else model()
    for key, value in data.model_dump().items():
        setattr(obj, key, value)
    db.add(obj)
    db.flush()
    audit(db, model.__name__.lower(), obj.id, "updated" if ident else "created")
    db.commit()
    return record(obj)

@app.get("/categories")
def categories(db=Depends(session)):
    return [record(x) for x in db.scalars(select(Category).order_by(Category.name))]

@app.post("/categories", status_code=201)
def add_category(data: CategoryInput, db=Depends(session)):
    return save_entity(db, Category, data)

@app.get("/warehouses")
def warehouses(db=Depends(session)):
    rows = analytics.report(db, "warehouses")
    stats = {r["Warehouse"]:r for r in rows}
    return [{**record(w), "units":stats.get(w.name,{}).get("Units",0), "value":stats.get(w.name,{}).get("Value",0)} for w in db.scalars(select(Warehouse).order_by(Warehouse.name))]

@app.post("/warehouses", status_code=201)
def add_warehouse(data: WarehouseInput, db=Depends(session)):
    return save_entity(db, Warehouse, data)

@app.put("/warehouses/{ident}")
def edit_warehouse(ident: str, data: WarehouseInput, db=Depends(session)):
    return save_entity(db, Warehouse, data, ident)

@app.get("/suppliers")
def suppliers(db=Depends(session)):
    return [record(x) for x in db.scalars(select(Supplier).order_by(Supplier.name))]

@app.post("/suppliers", status_code=201)
def add_supplier(data: SupplierInput, db=Depends(session)):
    return save_entity(db, Supplier, data)

@app.put("/suppliers/{ident}")
def edit_supplier(ident: str, data: SupplierInput, db=Depends(session)):
    return save_entity(db, Supplier, data, ident)

@app.get("/products")
def products(db=Depends(session)):
    return [record(p) for p in db.scalars(select(Product).order_by(Product.name))]

@app.post("/products", status_code=201)
def add_product(data: ProductInput, db=Depends(session)):
    return save_entity(db, Product, data)

@app.put("/products/{ident}")
def edit_product(ident: str, data: ProductInput, db=Depends(session)):
    return save_entity(db, Product, data, ident)

@app.delete("/products/{ident}")
def delete_product(ident: str, db=Depends(session)):
    p = require(db, Product, ident)
    if db.scalar(select(Movement.id).where(Movement.product_id == ident).limit(1)) or db.scalar(select(OrderItem.id).where(OrderItem.product_id == ident).limit(1)):
        raise HTTPException(409, "Products with transaction history cannot be deleted")
    if db.scalar(select(Inventory.id).where(Inventory.product_id == ident, Inventory.quantity > 0).limit(1)):
        raise HTTPException(409, "Move stock out before deleting this product")
    for model in (Inventory, Forecast, ModelMetric, Alert, Transfer):
        db.execute(delete(model).where(model.product_id == ident))
    db.delete(p)
    audit(db, "product", ident, "deleted")
    db.commit()
    return {"deleted":True}

@app.get("/inventory")
def inventory(q: str = "", category_id: str | None = None, warehouse_id: str | None = None,
              status: str | None = None, sort: str = "name", direction: Literal["asc","desc"] = "asc",
              page: int = 1, size: int = 25, db=Depends(session)):
    rows = catalog_rows(db, warehouse_id)
    if q: rows = [r for r in rows if q.lower() in (r["name"] + " " + r["sku"]).lower()]
    if category_id: rows = [r for r in rows if r["category_id"] == category_id]
    if status: rows = [r for r in rows if r["status"] == status]
    key = sort if sort in ("name","sku","quantity","value","category_name","warehouse_name") else "name"
    rows.sort(key=lambda r:r[key], reverse=direction=="desc")
    size, page = max(1,min(size,200)), max(1,page)
    return {"items":rows[(page-1)*size:page*size], "total":len(rows), "page":page, "size":size}

@app.get("/inventory/snapshot")
def inventory_snapshot(db=Depends(session)):
    return catalog_rows(db)

@app.get("/products/{ident}/details")
def product_details(ident: str, db=Depends(session)):
    p = require(db, Product, ident)
    return {**record(p), "inventory":[r for r in inventory_rows(db) if r["id"] == ident],
            "movements":analytics.movement_rows(db, 40, ident)}

@app.get("/inventory/export/{fmt}")
def export_inventory(fmt: Literal["csv","xlsx"], db=Depends(session)):
    rows = [{"SKU":r["sku"], "Product":r["name"], "Category":r["category_name"],
             "Warehouse":r["warehouse_name"], "Quantity":r["quantity"], "Unit":r["unit"],
             "Purchase cost":r["cost"], "Selling price":r["price"], "Minimum stock":r["min_stock"],
             "Maximum stock":r["max_stock"], "Reorder point":r["reorder_point"], "Lead days":r["lead_days"]}
            for r in catalog_rows(db)]
    content, mime = export(rows, fmt, "Inventory")
    return Response(content, media_type=mime, headers={"Content-Disposition":f'attachment; filename="inventory.{fmt}"'})

@app.post("/movements", status_code=201)
def add_movement(data: MovementInput, db=Depends(session)):
    delta = data.quantity * (-1 if data.kind in ("consumption","damage","adjustment_out") else 1)
    m = move(db, data.product_id, data.warehouse_id, delta, data.kind, data.reason)
    if data.kind == "consumption":
        forecast.detect(db, data.product_id, data.warehouse_id)
    forecast.detect_adjustment(db, data.product_id, data.warehouse_id, data.kind, data.quantity)
    db.commit()
    return record(m)

@app.post("/movements/sync", status_code=201)
def sync_movement(data: SyncedMovementInput, db=Depends(session)):
    previous=db.scalar(select(Movement).where(Movement.client_ref==data.client_ref))
    if previous: return record(previous)
    row=db.scalar(select(Inventory).where(Inventory.product_id==data.product_id,
        Inventory.warehouse_id==data.warehouse_id).with_for_update())
    if (row.version if row else 0)!=data.expected_version:
        raise HTTPException(409,"Stock changed since this movement was queued. Review the current balance.")
    delta=data.quantity*(-1 if data.kind in ("consumption","damage","adjustment_out") else 1)
    m=move(db,data.product_id,data.warehouse_id,delta,data.kind,data.reason)
    m.client_ref=data.client_ref
    if data.kind=="consumption": forecast.detect(db,data.product_id,data.warehouse_id)
    forecast.detect_adjustment(db,data.product_id,data.warehouse_id,data.kind,data.quantity)
    db.commit()
    return record(m)

@app.get("/movements")
def movements(product_id: str | None = None, warehouse_id: str | None = None, db=Depends(session)):
    return analytics.movement_rows(db, 200, product_id, warehouse_id)

@app.post("/transfers", status_code=201)
def add_transfer(data: TransferInput, db=Depends(session)):
    t = transfer(db, data)
    forecast.detect_adjustment(db, data.product_id, data.source_id, "transfer_out", data.quantity)
    db.commit()
    return record(t)

@app.get("/transfers")
def transfers(db=Depends(session)):
    return [record(x) for x in db.scalars(select(Transfer).order_by(Transfer.created_at.desc()).limit(200))]

@app.get("/orders")
def orders(db=Depends(session)):
    return [order_detail(db,x) for x in db.scalars(select(PurchaseOrder).order_by(PurchaseOrder.created_at.desc()))]

@app.post("/orders", status_code=201)
def add_order(data: OrderInput, db=Depends(session)):
    po = create_order(db, data)
    db.commit()
    return order_detail(db, po)

@app.post("/orders/{ident}/action")
def order_action(ident: str, data: OrderAction, db=Depends(session)):
    po = db.scalar(select(PurchaseOrder).where(PurchaseOrder.id == ident).with_for_update())
    if po is None: raise HTTPException(404, "Order not found")
    transition(db, po, data.action)
    db.commit()
    return order_detail(db, po)

@app.post("/orders/{ident}/receive")
def order_receive(ident: str, data: ReceiveInput, db=Depends(session)):
    po = db.scalar(select(PurchaseOrder).where(PurchaseOrder.id == ident).with_for_update())
    if po is None: raise HTTPException(404, "Order not found")
    receive(db, po, data.item_id, data.quantity)
    db.commit()
    return order_detail(db, po)

@app.get("/orders/{ident}/pdf")
def order_pdf(ident: str, db=Depends(session)):
    po = require(db, PurchaseOrder, ident)
    detail = order_detail(db, po)
    rows = [{"Product":i["product_name"], "Quantity":i["quantity"], "Unit cost":i["unit_cost"],
             "Total":round(i["quantity"]*i["unit_cost"],2)} for i in detail["items"]]
    content, mime = export(rows, "pdf", f'{po.number} | {detail["supplier_name"]} | {po.status}')
    return Response(content, media_type=mime, headers={"Content-Disposition":f'attachment; filename="{po.number}.pdf"'})

@app.post("/forecasts/generate")
def generate_forecast(data: ForecastInput, db=Depends(session)):
    method = forecast.generate(db, data.product_id, data.warehouse_id, data.horizon)
    audit(db, "forecast", data.product_id, "generated", method)
    db.commit()
    return forecast_view(data.product_id, data.warehouse_id, db)

@app.get("/forecasts")
def forecast_view(product_id: str, warehouse_id: str, db=Depends(session)):
    require(db, Product, product_id)
    require(db, Warehouse, warehouse_id)
    rows = db.scalars(select(Forecast).where(Forecast.product_id == product_id, Forecast.warehouse_id == warehouse_id).order_by(Forecast.day)).all()
    metrics = db.scalars(select(ModelMetric).where(ModelMetric.product_id == product_id, ModelMetric.warehouse_id == warehouse_id)).all()
    metric = next((m for m in metrics if rows and m.method == rows[0].method), metrics[0] if metrics else None)
    return {"forecast":[record(x) for x in rows], "metrics":record(metric) if metric else None, "comparison":[record(m) for m in metrics],
            "history":[{"day":d.isoformat(),"demand":v} for d,v in forecast.daily_history(db, product_id, warehouse_id, 90)],
            "recommendation":recommendation(db, product_id, warehouse_id)}

@app.get("/recommendations")
def recommendations(product_id: str, warehouse_id: str, db=Depends(session)):
    require(db, Warehouse, warehouse_id)
    return recommendation(db, product_id, warehouse_id)

@app.get("/alerts")
def alerts(db=Depends(session)):
    q = select(Alert, Product.name, Warehouse.name).join(Product, Alert.product_id == Product.id).join(Warehouse, Alert.warehouse_id == Warehouse.id).order_by(Alert.created_at.desc()).limit(200)
    return [{**record(a), "product_name":p, "warehouse_name":w} for a,p,w in db.execute(q)]

@app.post("/alerts/{ident}/read")
def read_alert(ident: str, db=Depends(session)):
    a = require(db, Alert, ident)
    a.read = True
    audit(db, "alert", a.id, "read")
    db.commit()
    return record(a)

ReportKind = Literal["valuation","movements","consumption","warehouses","suppliers","orders","dead-stock","forecasts"]
@app.get("/reports/{kind}")
def get_report(kind: ReportKind, warehouse_id: str | None = None, category_id: str | None = None,
               start: date | None = None, end: date | None = None, db=Depends(session)):
    return analytics.report(db, kind, warehouse_id, start, end, category_id)[:500]

@app.get("/reports/{kind}/export/{fmt}")
def export_report(kind: ReportKind, fmt: Literal["csv","xlsx","pdf"], warehouse_id: str | None = None,
                  category_id: str | None = None, start: date | None = None, end: date | None = None, db=Depends(session)):
    rows = analytics.report(db, kind, warehouse_id, start, end, category_id)
    content, mime = export(rows, fmt, "IntelliStock · " + kind)
    return Response(content, media_type=mime, headers={"Content-Disposition":f'attachment; filename="{kind}.{fmt}"'})

@app.post("/inventory/import")
async def import_products(request: Request, format: Literal["csv","xlsx"], db=Depends(session)):
    try:
        rows = read_table(await request.body(), format)
        if not rows: raise ValueError("The file has no rows")
        for row in rows:
            category = db.scalar(select(Category).where(Category.name == str(row["category"]).strip()))
            if not category: raise ValueError("Unknown category: " + str(row["category"]))
            supplier = db.scalar(select(Supplier).where(Supplier.name == str(row.get("supplier","")).strip()))
            data = ProductInput(sku=str(row["sku"]), name=str(row["name"]), category_id=category.id,
                supplier_id=supplier.id if supplier else None, cost=row["cost"], price=row["price"],
                min_stock=int(row.get("min_stock") or 10), max_stock=int(row.get("max_stock") or 100),
                reorder_point=int(row.get("reorder_point") or 20), lead_days=int(row.get("lead_days") or 7))
            p = Product(**data.model_dump())
            db.add(p)
            db.flush()
            audit(db, "product", p.id, "imported")
        db.commit()
        return {"imported":len(rows)}
    except (ValueError, KeyError, TypeError) as exc:
        db.rollback()
        raise HTTPException(422, str(exc))

@app.get("/assistant/provider")
def assistant_provider():
    return {"provider":"OpenAI" if language_model.available() else "Workspace queries"}

@app.get("/assistant")
def assistant(q: str, db=Depends(session)):
    interpreted=language_model.interpret(q)
    result=answer_assistant(interpreted or q,db)
    result["interpretation"]="OpenAI" if interpreted else "Workspace queries"
    return result

def answer_assistant(q, db):
    question = q.lower()
    d = analytics.dashboard(db, 30)
    if "run out" in question or "shortage" in question:
        import re
        match = re.search(r"(\d+)\s*days?", question)
        days = min(90, max(1, int(match.group(1)))) if match else 15
        qf = select(Forecast.product_id, Forecast.warehouse_id, func.sum(Forecast.demand)).where(
            Forecast.day > date.today(), Forecast.day <= date.today()+timedelta(days=days)
        ).group_by(Forecast.product_id, Forecast.warehouse_id)
        predicted = {(p,w):float(v) for p,w,v in db.execute(qf)}
        rows = sorted((r for r in inventory_rows(db) if (r["id"],r["warehouse_id"]) in predicted and
                       predicted[(r["id"],r["warehouse_id"])] > r["quantity"]),
                      key=lambda r:r["quantity"])
        names = ", ".join(r["name"] for r in rows[:5])
        return {"answer":f"{len(rows)} product locations have forecast demand above on-hand stock within {days} days. Examples include {names or 'none'}. Incoming orders are excluded.",
                "links":[{"label":"Forecasting","href":"/forecasting"}]}
    if "declining" in question:
        rows = []
        today = date.today()
        for p, w, recent, previous in db.execute(select(Movement.product_id, Movement.warehouse_id,
                func.sum(__import__("sqlalchemy").case((Movement.occurred_at >= today-timedelta(days=7), -Movement.quantity), else_=0)),
                func.sum(__import__("sqlalchemy").case((Movement.occurred_at < today-timedelta(days=7), -Movement.quantity), else_=0))
                ).where(Movement.kind=="consumption", Movement.occurred_at>=today-timedelta(days=14))
                .group_by(Movement.product_id, Movement.warehouse_id)):
            if previous and recent < previous: rows.append((p,w))
        names = ", ".join(require(db, Product, p).name for p,w in rows[:5])
        return {"answer":f"{len(rows)} product locations consumed fewer units in the most recent seven days than in the preceding seven days. Examples include {names or 'none'}.",
                "links":[{"label":"Consumption report","href":"/reports"}]}
    if "warehouse" in question and ("highest" in question or "value" in question):
        rows = analytics.report(db, "warehouses")
        rows.sort(key=lambda r:-r["Value"])
        text = f'{rows[0]["Warehouse"]} has the highest stock value at {rows[0]["Value"]:,.2f}.' if rows else "No warehouse inventory is recorded."
        return {"answer":text, "links":[{"label":"Warehouses","href":"/warehouses"}]}
    if "supplier" in question or "delay" in question:
        rows = db.scalars(select(PurchaseOrder).where(PurchaseOrder.expected_date < date.today(), PurchaseOrder.status.in_(["Ordered","Partially Received"]))).all()
        return {"answer":f"{len(rows)} open purchase orders are past their expected delivery date.", "links":[{"label":"Procurement","href":"/procurement"}]}
    if "reorder" in question or "stock" in question or "run out" in question:
        rows = sorted((r for r in inventory_rows(db) if r["status"] != "Healthy"), key=lambda r:r["quantity"])
        names = ", ".join(r["name"] for r in rows[:5])
        return {"answer":f'{len(rows)} product locations are at or below their reorder point. The lowest include {names or "none"}.', "links":[{"label":"Inventory","href":"/inventory"}]}
    if "report" in question:
        return {"answer":f'The current inventory valuation is {d["kpis"]["value"]:,.2f} across {d["kpis"]["products"]} products. Open reports to export a detailed breakdown.', "links":[{"label":"Reports","href":"/reports"}]}
    if "value" in question or "valuation" in question:
        return {"answer":f'The current inventory value is {d["kpis"]["value"]:,.2f} at purchase cost.', "links":[{"label":"Valuation report","href":"/reports"}]}
    return {"answer":"I can answer questions about stock levels, inventory value, warehouse value, delayed orders and reports. Try asking which products need reordering.", "links":[]}

