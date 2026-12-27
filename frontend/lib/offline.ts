"use client";
import type { Category, Product, Stock, Warehouse } from "./api";

type Snapshot = {inventory:Stock[]; products:Product[]; warehouses:Warehouse[]; categories:Category[]};
export type MovementDraft = {product_id:string; warehouse_id:string; quantity:number; kind:string; reason:string};
export type QueuedMovement = MovementDraft & {client_ref:string; expected_version:number; state:"pending"|"conflict"; message?:string; queued_at:string};
const snapshotKey="intellistock-offline-snapshot-v1", queueKey="intellistock-movement-queue-v1";
let syncing=false;
function read<T>(key:string, fallback:T):T {
  if(typeof window==="undefined") return fallback;
  try {const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as T:fallback;} catch{return fallback;}
}
function write(key:string,value:unknown) {
  localStorage.setItem(key,JSON.stringify(value));
  window.dispatchEvent(new Event("intellistock-offline"));
}
export function getQueue() {return read<QueuedMovement[]>(queueKey,[]);}
export function subscribeOffline(fn:()=>void) {
  window.addEventListener("storage",fn);window.addEventListener("intellistock-offline",fn);
  return ()=>{window.removeEventListener("storage",fn);window.removeEventListener("intellistock-offline",fn);};
}
export async function cacheWorkspace() {
  if(typeof window==="undefined" || !navigator.onLine) return;
  try {
    const paths=["/inventory/snapshot","/products","/warehouses","/categories"];
    const results=await Promise.all(paths.map(async p=>{const r=await fetch("/api"+p,{cache:"no-store"});if(!r.ok)throw new Error("Snapshot unavailable");return r.json();}));
    write(snapshotKey,{inventory:results[0],products:results[1],warehouses:results[2],categories:results[3]});
  } catch {}
}
function projected(snapshot:Snapshot):Stock[] {
  const rows=snapshot.inventory.map(r=>({...r}));
  for(const q of getQueue().filter(x=>x.state==="pending")) {
    let row=rows.find(r=>r.id===q.product_id && r.warehouse_id===q.warehouse_id);
    if(!row) {
      const p=snapshot.products.find(p=>p.id===q.product_id), w=snapshot.warehouses.find(w=>w.id===q.warehouse_id);
      if(!p||!w) continue;
      row={...p,inventory_id:p.id+"-"+w.id,warehouse_id:w.id,warehouse_name:w.name,
        category_name:snapshot.categories.find(c=>c.id===p.category_id)?.name||"",quantity:0,version:0,status:"Out of stock",value:0};
      const unassigned=rows.findIndex(r=>r.id===p.id&&!r.warehouse_id);
      if(unassigned>=0)rows.splice(unassigned,1);
      rows.push(row);
    }
    row.quantity+=q.quantity*(["consumption","damage","adjustment_out"].includes(q.kind)?-1:1);
    row.version=row.version===0?2:row.version+1;
    row.value=row.quantity*row.cost;
    row.status=row.quantity===0?"Out of stock":row.quantity<=row.reorder_point?"Low stock":"Healthy";
  }
  return rows;
}
export function offlineResponse(path:string):unknown|undefined {
  const snapshot=read<Snapshot|null>(snapshotKey,null);
  if(!snapshot)return undefined;
  const [route,query=""]=path.split("?");
  if(route==="/products")return snapshot.products;
  if(route==="/warehouses")return snapshot.warehouses;
  if(route==="/categories")return snapshot.categories;
  if(route==="/inventory") {
    const params=new URLSearchParams(query), q=(params.get("q")||"").toLowerCase();
    let rows=projected(snapshot).filter(r=>(r.name+" "+r.sku).toLowerCase().includes(q) &&
      (!params.get("warehouse_id")||r.warehouse_id===params.get("warehouse_id")) &&
      (!params.get("category_id")||r.category_id===params.get("category_id")) &&
      (!params.get("status")||r.status===params.get("status")));
    const key=params.get("sort")||"name", allowed=["name","sku","quantity","value","category_name","warehouse_name"];
    const field=(allowed.includes(key)?key:"name") as keyof Stock;
    rows=rows.sort((a,b)=>String(a[field]).localeCompare(String(b[field]),undefined,{numeric:true})*(params.get("direction")==="desc"?-1:1));
    const size=Math.max(1,Math.min(200,Number(params.get("size"))||25)), page=Math.max(1,Number(params.get("page"))||1);
    return {items:rows.slice((page-1)*size,page*size),total:rows.length,page,size};
  }
  return undefined;
}
export function enqueueMovement(draft:MovementDraft) {
  const snapshot=read<Snapshot|null>(snapshotKey,null);
  if(!snapshot)throw new Error("Connect once to download the inventory snapshot before recording offline.");
  const queue=getQueue();
  if(queue.some(q=>q.product_id===draft.product_id&&q.warehouse_id===draft.warehouse_id&&q.state==="conflict"))
    throw new Error("Resolve the earlier queued movement for this location first.");
  if(!snapshot.products.some(p=>p.id===draft.product_id)||!snapshot.warehouses.some(w=>w.id===draft.warehouse_id))
    throw new Error("This product or warehouse is unavailable in the offline snapshot.");
  const row=projected(snapshot).find(r=>r.id===draft.product_id&&r.warehouse_id===draft.warehouse_id);
  if(["consumption","damage","adjustment_out"].includes(draft.kind) && (row?.quantity||0)<draft.quantity)
    throw new Error("The cached stock balance is too low for this movement.");
  const queued:QueuedMovement={...draft,client_ref:crypto.randomUUID(),expected_version:row?.version||0,state:"pending",queued_at:new Date().toISOString()};
  write(queueKey,[...queue,queued]);
  return queued;
}
export function discardMovement(id:string) {
  write(queueKey,getQueue().filter(q=>q.client_ref!==id));
}
export function retryMovement(id:string) {
  write(queueKey,getQueue().map(q=>q.client_ref===id?{...q,state:"pending",message:undefined}:q));
}
export async function syncMovements():Promise<boolean> {
  if(syncing || !navigator.onLine)return false;
  syncing=true;
  let changed=false;
  try {
    const blocked=new Set<string>();
    for(const q of getQueue()) {
      const location=q.product_id+":"+q.warehouse_id;
      if(q.state==="conflict"){blocked.add(location);continue;}
      if(blocked.has(location))continue;
      let response:Response;
      try {response=await fetch("/api/movements/sync",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(q)});}
      catch {break;}
      if(response.ok) {
        write(queueKey,getQueue().filter(x=>x.client_ref!==q.client_ref));changed=true;
      } else if(response.status===409||response.status===422||response.status===404) {
        let message="Review the current stock balance before recording this movement.";
        try {const body=await response.json();if(typeof body.detail==="string")message=body.detail;}catch{}
        write(queueKey,getQueue().map(x=>x.client_ref===q.client_ref?{...x,state:"conflict",message}:x));
        blocked.add(location);
      } else break;
    }
    if(changed)await cacheWorkspace();
    return changed;
  } finally {syncing=false;}
}

