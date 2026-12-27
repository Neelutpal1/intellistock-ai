import { offlineResponse } from "./offline";
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response:Response;
  try {
    if(typeof navigator!=="undefined" && !navigator.onLine && !options?.method) {
      const cached=offlineResponse(path);
      if(cached!==undefined)return cached as T;
    }
    response=await fetch("/api" + path, {
      ...options, cache: "no-store",
      headers: { ...(options?.body instanceof ArrayBuffer ? {} : { "Content-Type": "application/json" }), ...options?.headers }
    });
  } catch(error) {
    if(!options?.method) {
      const cached=offlineResponse(path);
      if(cached!==undefined)return cached as T;
    }
    throw error;
  }
  if (!response.ok) {
    let detail = "The request could not be completed.";
    try {
      const data = await response.json();
      detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {}
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}
export function send<T>(path: string, data: unknown, method = "POST") {
  return api<T>(path, { method, body: JSON.stringify(data) });
}
export function money(value: number, compact = false) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD",
    maximumFractionDigits: compact ? 1 : 0, notation: compact ? "compact" : "standard" }).format(value);
}
export function number(value: number) { return new Intl.NumberFormat("en-US").format(Math.round(value)); }
export function shortDate(value: string) {
  return new Date(value.length === 10 ? value + "T12:00:00" : value).toLocaleDateString("en-US", {month:"short", day:"numeric"});
}
export type Entity = { id: string; created_at?: string; updated_at?: string };
export type Category = Entity & { name: string };
export type Warehouse = Entity & { name: string; location: string; capacity: number; units?: number; value?: number };
export type Supplier = Entity & { name: string; contact: string; email: string; phone: string; address: string; lead_days: number; rating: number };
export type Product = Entity & { sku: string; name: string; description: string; category_id: string; supplier_id: string | null; unit: string; cost: number; price: number; min_stock: number; max_stock: number; reorder_point: number; lead_days: number; image_url: string };
export type Stock = Product & { inventory_id: string; warehouse_id: string; warehouse_name: string; category_name: string; quantity: number; status: string; value: number; version: number };
export type Movement = Entity & { product_id: string; warehouse_id: string; product_name: string; warehouse_name: string; quantity: number; kind: string; reason: string; occurred_at: string };
export type OrderItem = Entity & { product_id: string; product_name: string; quantity: number; received: number; unit_cost: number };
export type Order = Entity & { number: string; supplier_id: string; supplier_name: string; warehouse_id: string; warehouse_name: string; status: string; expected_date: string; note: string; items: OrderItem[]; total: number };
export type Dashboard = { synthetic: boolean; kpis: { products: number; value: number; warehouses: number; low: number; out: number; pending: number; consumption_30d: number; forecast_30d: number; dead_stock: number; turnover_30d: number }; series: {date: string; value: number; consumption: number}[]; health: Record<string,number>; categories: {name: string; value: number}[]; watchlist: Stock[]; orders: Order[] };
export type Alert = Entity & { product_id: string; product_name: string; warehouse_name: string; severity: string; explanation: string; kind: string; read: boolean };
export type ModelScore = {method: string; mae: number | null; rmse: number | null; wape: number | null; trained_at: string};
export type ForecastView = { forecast: {day: string; demand: number; method: string}[]; history: {day: string; demand: number}[]; metrics: ModelScore | null; comparison: ModelScore[]; recommendation: {stock: number; incoming: number; daily_demand: number; lead_days: number; lead_demand: number; safety_stock: number; reorder_point: number; target: number; quantity: number; method: string} };

