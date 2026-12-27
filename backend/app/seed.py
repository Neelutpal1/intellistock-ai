"""Populate a new database with deterministic, clearly synthetic demonstration records."""
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
import math
import random
from sqlalchemy import select, insert, func
from .db import Session
from .models import *
from .forecast import generate, metrics
from .services import audit, move

CATALOG = {
    "Electronics": ["USB-C Hub", "Wireless Mouse", "Mechanical Keyboard", "HD Webcam", "Power Adapter", "Display Cable"],
    "Office Supplies": ["Notebook", "Ballpoint Set", "Desk Organizer", "Copy Paper", "Label Roll", "Stapler"],
    "Packaging": ["Shipping Carton", "Kraft Mailer", "Bubble Wrap", "Packing Tape", "Pallet Wrap", "Foam Insert"],
    "Safety Gear": ["Work Gloves", "Safety Glasses", "Reflective Vest", "Dust Mask", "Hard Hat", "Ear Protectors"],
    "Industrial Parts": ["Bearing Kit", "Drive Belt", "Steel Coupling", "Hydraulic Seal", "Air Filter", "Mounting Bracket"],
    "Facilities": ["LED Panel", "Cleaning Wipes", "Storage Bin", "Utility Cart", "Floor Mat", "Hand Soap"],
}
SUPPLIERS = ["Northstar Components", "Atlas Supply Co.", "Meridian Industrial", "Crestline Wholesale", "Harbor Packaging",
             "Vertex Distribution", "Summit Office Goods", "Evergreen Facilities", "Pioneer Safety", "Westfield Trading"]

def seed(product_count=120):
    rng = random.Random(4317)
    today = date.today()
    with Session() as db:
        if db.scalar(select(func.count()).select_from(Product)):
            print("Database already contains products; seed skipped.")
            return
        cats = [Category(name=n) for n in CATALOG]
        warehouses = [Warehouse(name=n, location=l, capacity=c) for n,l,c in [
            ("East Distribution", "Newark, NJ", 100000), ("Central Fulfillment", "Columbus, OH", 80000),
            ("West Logistics", "Reno, NV", 75000)]]
        suppliers = [Supplier(name=n, contact=f"Supply team {i+1}", email=f"orders{i+1}@example.com",
            phone=f"+1 555 010 {1000+i}", address="Demonstration address", lead_days=4+i%10,
            rating=round(3.5+(i%5)*0.3,1)) for i,n in enumerate(SUPPLIERS)]
        db.add_all(cats+warehouses+suppliers)
        db.flush()
        products, inventory, movements, forecasts, scores = [], [], [], [], []
        for i in range(product_count):
            ci, variant = i%6, i//6
            name = CATALOG[cats[ci].name][variant%6] + f" · Series {variant//6+1}"
            cost = Decimal(str(round(rng.uniform(8, 260),2)))
            p = Product(sku=f"IS-{ci+1:02d}{i+1:03d}", name=name, category_id=cats[ci].id,
                supplier_id=suppliers[i%10].id, unit="unit", cost=cost, price=round(cost*Decimal("1.42"),2),
                min_stock=12+i%12, max_stock=180+i%8*25, reorder_point=35+i%8*3,
                lead_days=4+i%10, description="Synthetic demonstration catalog item.")
            products.append(p)
        db.add_all(products)
        db.flush()
        for i,p in enumerate(products):
            chosen = [warehouses[i%3], warehouses[(i+1)%3]] if i%4 else warehouses
            for wi,w in enumerate(chosen):
                stock = 130 + rng.randrange(100)
                opening = datetime.combine(today-timedelta(days=365), time(8), timezone.utc)
                movements.append(dict(product_id=p.id, warehouse_id=w.id, quantity=stock, kind="addition",
                    reason="Synthetic opening stock", occurred_at=opening))
                last = []
                for d in range(364, 0, -1):
                    day = today-timedelta(days=d)
                    season = 1 + 0.25*math.sin(2*math.pi*day.timetuple().tm_yday/365)
                    used = max(0, round(rng.gauss((3+i%8)*season*(0.55 if day.weekday()>4 else 1), 2.2)))
                    if d == 1 and i%23 == 0: used += 35
                    if i%19 == 7 and d <= 105: used = 0
                    if used > stock: used = stock
                    if used:
                        stock -= used
                        movements.append(dict(product_id=p.id, warehouse_id=w.id, quantity=-used, kind="consumption",
                            reason="Synthetic daily demand", occurred_at=datetime.combine(day,time(16),timezone.utc)))
                    if stock < p.reorder_point and d > 4:
                        qty = p.max_stock-stock
                        stock += qty
                        movements.append(dict(product_id=p.id, warehouse_id=w.id, quantity=qty, kind="purchase_receipt",
                            reason="Synthetic replenishment", occurred_at=datetime.combine(day,time(18),timezone.utc)))
                    if d <= 60: last.append(float(used))
                if i%11 == 0 and wi == 0:
                    target = 0 if i%22 == 0 else 8
                    delta = target-stock
                    if delta:
                        movements.append(dict(product_id=p.id, warehouse_id=w.id, quantity=delta,
                            kind="adjustment_in" if delta>0 else "adjustment_out", reason="Synthetic stock count",
                            occurred_at=datetime.combine(today,time(8),timezone.utc)))
                    stock = target
                inventory.append(dict(product_id=p.id, warehouse_id=w.id, quantity=stock))
                avg = sum(last[-7:])/7
                for d in range(1,31):
                    forecasts.append(dict(product_id=p.id, warehouse_id=w.id, day=today+timedelta(days=d),
                        demand=avg, method="Moving average"))
                actual, predicted = [], []
                for j in range(len(last)-28,len(last)):
                    actual.append(last[j])
                    predicted.append(sum(last[j-7:j])/7)
                mae, rmse, wape = metrics(actual, predicted)
                scores.append(dict(product_id=p.id, warehouse_id=w.id, method="Moving average", mae=mae, rmse=rmse, wape=wape))
        for offset in range(0,len(movements),5000):
            db.execute(insert(Movement), movements[offset:offset+5000])
        db.execute(insert(Inventory), inventory)
        for offset in range(0,len(forecasts),5000):
            db.execute(insert(Forecast), forecasts[offset:offset+5000])
        db.execute(insert(ModelMetric), scores)
        for i in range(18):
            p, w, s = products[i], warehouses[i%3], suppliers[i%10]
            status = ["Pending Approval","Ordered","Approved","Received","Draft","Partially Received"][i%6]
            expected = today-timedelta(days=1) if status in ("Received","Partially Received") else today+timedelta(days=(i%9)-3)
            po = PurchaseOrder(number=f"PO-DEMO-{i+1:03d}", supplier_id=s.id, warehouse_id=w.id,
                expected_date=expected, status=status,
                created_at=now()-timedelta(days=i+1))
            db.add(po)
            db.flush()
            item = OrderItem(order_id=po.id, product_id=p.id, quantity=60+i*5, unit_cost=p.cost,
                received=(60+i*5 if status=="Received" else 20 if status=="Partially Received" else 0))
            db.add(item)
            db.flush()
            if item.received:
                stamp = now()-timedelta(days=i+1)+timedelta(hours=1)
                receipt = Receipt(order_id=po.id,item_id=item.id,quantity=item.received,created_at=stamp)
                db.add(receipt)
                db.flush()
                move(db, p.id, w.id, item.received, "purchase_receipt", "Synthetic goods receipt", receipt.id, stamp)
            audit(db, "purchase_order", po.id, "Synthetic order")
        for i in (0, min(23, product_count-1), min(46, product_count-1)):
            p, w = products[i], warehouses[i%3]
            db.add(Alert(product_id=p.id, warehouse_id=w.id, severity="High", kind="Consumption",
                explanation="Synthetic demand spike exceeds the recent daily average.", created_at=now()-timedelta(days=1)))
        audit(db, "workspace", "demo", "Synthetic dataset seeded")
        db.commit()
        # Train a small set of representative product models. Other locations retain the measured baseline.
        for i in (1,2,3):
            generate(db, products[i].id, warehouses[i%3].id, 30)
            audit(db, "forecast", products[i].id, "generated", "Random forest")
        db.commit()
        print(f"Seeded {len(products)} synthetic products, {len(inventory)} stock locations and {len(movements)} movements.")

if __name__ == "__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("--hosted-demo",action="store_true")
    args=parser.parse_args()
    seed(36 if args.hosted_demo else 120)

