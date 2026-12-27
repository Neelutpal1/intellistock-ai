from datetime import date, datetime, timedelta, timezone
from sqlalchemy import select
from app.models import Movement, Inventory
from app.forecast import metrics

def movement(client, product, warehouse, quantity, kind="addition"):
    return client.post("/movements", json={"product_id":product["id"],"warehouse_id":warehouse["id"],
        "quantity":quantity,"kind":kind,"reason":"Test stock count"})

def test_inventory_and_dashboard(catalog):
    client, _, p, wh, _, _ = catalog
    assert client.get("/inventory").json()["items"][0]["quantity"] == 0
    assert movement(client,p,wh,50).status_code == 201
    assert movement(client,p,wh,10,"consumption").status_code == 201
    rows = client.get("/inventory",params={"q":"P-001"}).json()
    assert rows["total"] == 1 and rows["items"][0]["quantity"] == 40
    data = client.get("/dashboard?days=30").json()
    assert data["kpis"]["value"] == 400
    assert data["kpis"]["products"] == 1
    assert data["health"]["Healthy"] == 1

def test_stock_cannot_go_negative(catalog):
    client, _, p, wh, _, _ = catalog
    movement(client,p,wh,4)
    assert movement(client,p,wh,5,"damage").status_code == 409
    assert client.get("/inventory").json()["items"][0]["quantity"] == 4

def test_transfer_is_atomic(catalog):
    client, _, p, wh, west, _ = catalog
    movement(client,p,wh,30)
    body={"product_id":p["id"],"source_id":wh["id"],"destination_id":west["id"],"quantity":40}
    assert client.post("/transfers",json=body).status_code == 409
    assert client.get("/transfers").json() == []
    body["quantity"]=12
    assert client.post("/transfers",json=body).status_code == 201
    rows=client.get("/inventory").json()["items"]
    assert {r["warehouse_name"]:r["quantity"] for r in rows} == {"East":18,"West":12}

def test_procurement_lifecycle(catalog):
    client, _, p, wh, _, supplier = catalog
    order=client.post("/orders",json={"supplier_id":supplier["id"],"warehouse_id":wh["id"],
        "expected_date":date.today().isoformat(),"items":[{"product_id":p["id"],"quantity":10,"unit_cost":10}]}).json()
    assert order["status"] == "Draft" and order["total"] == 100
    ident=order["id"]
    assert client.post(f"/orders/{ident}/action",json={"action":"approve"}).status_code == 409
    for action,status in [("submit","Pending Approval"),("approve","Approved"),("order","Ordered")]:
        result=client.post(f"/orders/{ident}/action",json={"action":action})
        assert result.status_code == 200 and result.json()["status"] == status
    item=order["items"][0]["id"]
    r=client.post(f"/orders/{ident}/receive",json={"item_id":item,"quantity":4})
    assert r.json()["status"] == "Partially Received"
    assert client.post(f"/orders/{ident}/receive",json={"item_id":item,"quantity":7}).status_code == 422
    r=client.post(f"/orders/{ident}/receive",json={"item_id":item,"quantity":6})
    assert r.json()["status"] == "Received"
    assert client.get("/inventory").json()["items"][0]["quantity"] == 10
    assert client.get(f"/orders/{ident}/pdf").content.startswith(b"%PDF")

def test_product_validation_and_history(catalog):
    client, _, p, wh, _, _ = catalog
    assert client.post("/products",json={"sku":"bad","name":"Bad","category_id":p["category_id"],
        "cost":-1,"price":2}).status_code == 422
    movement(client,p,wh,1)
    assert client.delete("/products/"+p["id"]).status_code == 409

def test_forecast_and_reports(catalog):
    client, factory, p, wh, _, _ = catalog
    with factory.begin() as db:
        for i in range(100):
            db.add(Movement(product_id=p["id"],warehouse_id=wh["id"],quantity=-(i%5+1),
                kind="consumption",reason="Historical demand",
                occurred_at=datetime.now(timezone.utc)-timedelta(days=i+1)))
    result=client.post("/forecasts/generate",json={"product_id":p["id"],"warehouse_id":wh["id"],"horizon":7})
    assert result.status_code == 200
    data=result.json()
    assert len(data["forecast"]) == 7 and data["metrics"]["method"] == "Random forest"
    assert data["metrics"]["mae"] >= 0
    for fmt,signature in [("pdf",b"%PDF"),("xlsx",b"PK")]:
        r=client.get("/reports/valuation/export/"+fmt)
        assert r.status_code == 200 and r.content.startswith(signature)
    assert client.get("/reports/consumption/export/csv").status_code == 200

def test_short_history_uses_baseline(catalog):
    client, _, p, wh, _, _ = catalog
    r=client.post("/forecasts/generate",json={"product_id":p["id"],"warehouse_id":wh["id"],"horizon":30})
    assert r.json()["metrics"]["method"] == "Moving average"
    assert all(x["demand"] == 0 for x in r.json()["forecast"])

def test_metrics_and_assistant(catalog):
    client, _, p, wh, _, _ = catalog
    movement(client,p,wh,20)
    assert metrics([2,4],[1,5]) == (1.0,1.0,1/3)
    assert "200.00" in client.get("/assistant",params={"q":"What is the inventory value?"}).json()["answer"]

def test_assistant_interpretation(catalog, monkeypatch):
    from app import language_model
    client, _, p, wh, _, _ = catalog
    movement(client,p,wh,20)
    monkeypatch.setattr(language_model,"interpret",lambda question:"What is the total inventory value?")
    result=client.get("/assistant",params={"q":"How much is everything worth?"}).json()
    assert result["interpretation"]=="OpenAI" and "200.00" in result["answer"]

def test_import_and_export(catalog):
    client, _, _, _, _, _ = catalog
    content=b"sku,name,category,cost,price\nP-002,Seal,Parts,4.50,8.00\n"
    result=client.post("/inventory/import?format=csv",content=content)
    assert result.status_code == 200 and result.json()["imported"] == 1
    assert client.get("/inventory",params={"q":"P-002"}).json()["total"] == 1
    assert b"SKU" in client.get("/inventory/export/csv").content

def test_reorder_accounts_for_incoming(catalog):
    client, _, p, wh, _, supplier = catalog
    order=client.post("/orders",json={"supplier_id":supplier["id"],"warehouse_id":wh["id"],
        "expected_date":date.today().isoformat(),"items":[{"product_id":p["id"],"quantity":10,"unit_cost":10}]}).json()
    for action in ["submit","approve"]:
        assert client.post("/orders/"+order["id"]+"/action",json={"action":action}).status_code == 200
    result=client.get("/recommendations",params={"product_id":p["id"],"warehouse_id":wh["id"]}).json()
    assert result["incoming"] == 10 and result["quantity"] == 90

def test_stock_event_alert(catalog):
    client, _, p, wh, _, _ = catalog
    assert movement(client,p,wh,100,"adjustment_in").status_code == 201
    alert=client.get("/alerts").json()[0]
    assert alert["kind"] == "Stock event"
    assert client.post("/alerts/"+alert["id"]+"/read").json()["read"] is True

def test_purchase_request_conversion(catalog):
    client, _, p, wh, _, supplier = catalog
    result=client.post("/purchase-requests",json={"warehouse_id":wh["id"],"reason":"Restock",
        "items":[{"product_id":p["id"],"quantity":12}]})
    assert result.status_code==201
    ident=result.json()["id"]
    converted=client.post(f"/purchase-requests/{ident}/convert",json={"supplier_id":supplier["id"],
        "expected_date":date.today().isoformat()})
    assert converted.json()["status"]=="Converted"
    assert converted.json()["order_id"]
    assert client.post(f"/purchase-requests/{ident}/cancel").status_code==409
    assert client.post(f"/purchase-requests/{ident}/convert",json={"supplier_id":supplier["id"],
        "expected_date":date.today().isoformat()}).status_code==409

def test_offline_movement_sync(catalog):
    from uuid import uuid4
    client, _, p, wh, _, _=catalog
    body={"product_id":p["id"],"warehouse_id":wh["id"],"quantity":10,"kind":"addition",
        "reason":"Offline count","client_ref":str(uuid4()),"expected_version":0}
    first=client.post("/movements/sync",json=body)
    assert first.status_code==201
    assert client.post("/movements/sync",json=body).json()["id"]==first.json()["id"]
    body["client_ref"]=str(uuid4())
    assert client.post("/movements/sync",json=body).status_code==409
    assert client.get("/inventory").json()["items"][0]["quantity"]==10

def test_scheduled_notification_delivery(catalog, monkeypatch):
    from app import notifications
    from app.models import Alert
    client, factory, p, wh, _, _=catalog
    for key in ("RESEND_API_KEY","NOTIFICATION_EMAIL_FROM","NOTIFICATION_EMAIL_TO","PUSHOVER_APP_TOKEN","PUSHOVER_USER_KEY"):
        monkeypatch.setenv(key,"test")
    settings={"email":True,"push":True,"kinds":["Stock level"],"minimum":"High"}
    assert client.put("/notification-settings",json=settings).status_code==200
    with factory.begin() as db:
        db.add(Alert(product_id=p["id"],warehouse_id=wh["id"],severity="Critical",kind="Stock level",explanation="Out of stock"))
        db.add(Alert(product_id=p["id"],warehouse_id=wh["id"],severity="Medium",kind="Stock level",explanation="Low priority"))
    sent=[]
    with factory.begin() as db:
        assert notifications.dispatch(db,lambda channel,alert:sent.append((channel,alert.id)))==2
    with factory.begin() as db:
        assert notifications.dispatch(db,lambda channel,alert:sent.append((channel,alert.id)))==0
    assert sorted(channel for channel,_ in sent)==["email","push"]

def test_notification_provider_required(catalog, monkeypatch):
    client, _, _, _, _, _=catalog
    monkeypatch.delenv("RESEND_API_KEY",raising=False)
    result=client.put("/notification-settings",json={"email":True,"push":False,"kinds":["Approval"],"minimum":"Medium"})
    assert result.status_code==409

