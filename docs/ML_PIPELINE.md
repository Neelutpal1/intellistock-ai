# Forecasting pipeline

The forecasting service builds a daily consumption series for each product and warehouse. Missing days are treated as zero consumption. Features include lagged demand, seven-day and 28-day averages, weekday, month, annual seasonal terms, category and lead time.

## Training

With at least 45 active days, a random forest is trained on the earlier part of the series. The most recent 28 days form a chronological validation window. Validation uses observed prior days for one-step predictions. The model is then fitted on the full history and generates future values recursively.

Sparse histories use a seven-day moving average. Both methods are evaluated with MAE, RMSE and WAPE. WAPE is unavailable when actual demand totals zero. These metrics describe the validation window and do not guarantee future accuracy.

## Replenishment

The recommendation estimates lead-time demand from stored forecasts or a 30-day consumption average. Safety stock uses the product minimum. The reorder point is the greater of the configured point and lead-time demand plus safety stock. The recommended quantity fills the gap to target stock after subtracting on-hand and incoming quantities.

## Anomalies

New consumption is compared with the mean and standard deviation of the previous 60 days. A daily total above three standard deviations is recorded as an alert when historical variation is available.

