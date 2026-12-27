from collections import defaultdict
from datetime import date, timedelta
import math
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sqlalchemy import select, delete
from .models import Movement, Product, Warehouse, Forecast, ModelMetric, now
from .services import require

def daily_history(db, product_id, warehouse_id, days=365):
    end = date.today()
    start = end - timedelta(days=days)
    rows = db.scalars(select(Movement).where(Movement.product_id == product_id,
        Movement.warehouse_id == warehouse_id, Movement.kind == "consumption",
        Movement.occurred_at >= start)).all()
    totals = defaultdict(float)
    for r in rows:
        totals[r.occurred_at.date()] += max(0, -r.quantity)
    dates = [start + timedelta(days=i) for i in range(days)]
    series = pd.Series(dict(totals), dtype="float64").reindex(dates, fill_value=0)
    return list(zip(dates, series.to_list()))

def features(day, values, category, lead):
    tail = values[-28:] or [0.0]
    return [values[-1] if values else 0, values[-7] if len(values) >= 7 else 0,
            float(np.mean(values[-7:])) if values else 0, float(np.mean(tail)),
            day.weekday(), day.month, math.sin(2 * math.pi * day.timetuple().tm_yday / 365.25),
            math.cos(2 * math.pi * day.timetuple().tm_yday / 365.25), category, lead]

def metrics(actual, predicted):
    a, p = np.asarray(actual), np.asarray(predicted)
    err = np.abs(a - p)
    return float(np.mean(err)), float(np.sqrt(np.mean((a-p)**2))), float(err.sum()/a.sum()) if a.sum() else None

def generate(db, product_id, warehouse_id, horizon=30):
    product = require(db, Product, product_id)
    require(db, Warehouse, warehouse_id)
    history = daily_history(db, product_id, warehouse_id)
    values = [v for _, v in history]
    active = sum(v > 0 for v in values)
    category = int(product.category_id.replace("-", "")[:6], 16) % 100
    method = "Moving average"
    score = (None, None, None)
    actual, baseline_predictions = [], []
    for i in range(max(7, len(values)-28), len(values)):
        actual.append(values[i])
        baseline_predictions.append(float(np.mean(values[max(0,i-7):i])))
    baseline_score = metrics(actual, baseline_predictions) if actual else (None, None, None)
    model = None
    if active >= 45 and len(values) >= 100:
        x = [features(d, values[:i], category, product.lead_days) for i, (d, _) in enumerate(history) if i >= 28]
        y = values[28:]
        split = len(y) - 28
        model = RandomForestRegressor(n_estimators=60, min_samples_leaf=3, random_state=42, n_jobs=1)
        model.fit(x[:split], y[:split])
        predicted = np.maximum(0, model.predict(x[split:]))
        score = metrics(y[split:], predicted)
        model.fit(x, y)
        method = "Random forest"
    else:
        score = baseline_score
    db.execute(delete(Forecast).where(Forecast.product_id == product_id, Forecast.warehouse_id == warehouse_id))
    db.execute(delete(ModelMetric).where(ModelMetric.product_id == product_id, ModelMetric.warehouse_id == warehouse_id))
    stamp = now()
    for i in range(horizon):
        day = date.today() + timedelta(days=i+1)
        value = float(model.predict([features(day, values, category, product.lead_days)])[0]) if model else float(np.mean(values[-7:]))
        value = max(0, value)
        values.append(value)
        db.add(Forecast(product_id=product_id, warehouse_id=warehouse_id, day=day, demand=value, method=method, trained_at=stamp))
    db.add(ModelMetric(product_id=product_id, warehouse_id=warehouse_id, method=method,
                       mae=score[0], rmse=score[1], wape=score[2], trained_at=stamp))
    if model:
        db.add(ModelMetric(product_id=product_id, warehouse_id=warehouse_id, method="Moving average",
                           mae=baseline_score[0], rmse=baseline_score[1], wape=baseline_score[2], trained_at=stamp))
    db.flush()
    return method

def detect(db, product_id, warehouse_id):
    from .models import Alert
    from sqlalchemy import func
    from datetime import datetime, timezone
    baseline = np.array([v for _, v in daily_history(db, product_id, warehouse_id, 60)])
    today_start = datetime.combine(date.today(), datetime.min.time(), timezone.utc)
    current = float(db.scalar(select(func.coalesce(func.sum(-Movement.quantity), 0)).where(
        Movement.product_id==product_id, Movement.warehouse_id==warehouse_id,
        Movement.kind=="consumption", Movement.occurred_at>=today_start)) or 0)
    mean, sd = float(np.mean(baseline)), float(np.std(baseline))
    if sd > 0 and current > mean + 3 * sd:
        existing = db.scalar(select(Alert.id).where(Alert.product_id==product_id, Alert.warehouse_id==warehouse_id,
            Alert.kind=="Consumption", Alert.created_at>=today_start))
        if existing:
            return
        explanation = f"Daily consumption of {current:.0f} units exceeds the recent average of {mean:.1f}."
        db.add(Alert(product_id=product_id, warehouse_id=warehouse_id, severity="High", kind="Consumption", explanation=explanation))

def detect_adjustment(db, product_id, warehouse_id, kind, quantity):
    from .models import Alert
    if kind not in ("adjustment_in", "adjustment_out", "transfer_out"):
        return
    product = require(db, Product, product_id)
    if quantity >= product.max_stock:
        db.add(Alert(product_id=product_id, warehouse_id=warehouse_id, severity="High", kind="Stock event",
            explanation=f"A {kind.replace('_',' ')} of {quantity} units meets or exceeds the configured maximum stock of {product.max_stock}."))

