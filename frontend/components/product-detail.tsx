"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Pencil, Package } from "lucide-react";
import { type Product, type Stock, type Movement, money, shortDate } from "@/lib/api";
import { useData, useWorkspace } from "@/lib/workspace";
import { PageHeading, State, Badge, statusTone } from "./ui";
import { EntityForm, MovementForm } from "./forms";
import { productSpecs } from "./inventory";

export function ProductDetailPage({id}:{id:string}) {
  const {data,error,loading}=useData<Product & {inventory:Stock[]; movements:Movement[]}>("/products/"+id+"/details");
  const {categories}=useWorkspace();
  const {data:products=[]}=useData<Product[]>("/products");
  const {data:suppliers=[]}=useData<{id:string;name:string}[]>("/suppliers");
  const [modal,setModal]=useState<"edit"|"move"|null>(null);
  return <>
    <Link className="text-link back-link" href="/inventory"><ArrowLeft size={15}/>Inventory</Link>
    <PageHeading title={data?.name||"Product details"} subtitle={data?data.sku+" · "+(categories.find(c=>c.id===data.category_id)?.name||""):"Product information and stock history"}>
      {data&&<><button className="btn secondary" onClick={()=>setModal("edit")}><Pencil size={16}/>Edit product</button>
        <button className="btn primary" onClick={()=>setModal("move")}><Plus size={16}/>Record movement</button></>}
    </PageHeading>
    <State error={error} loading={loading&&!data}/>
    {data&&<><section className="panel"><div className="panel-header"><div><div className="section-kicker">CATALOG</div><h2>Product information</h2></div><span className="metric-icon teal"><Package size={20}/></span></div>
      <div className="detail-grid">{[["Purchase cost",money(data.cost)],["Selling price",money(data.price)],["Unit",data.unit],
        ["Reorder point",data.reorder_point],["Maximum stock",data.max_stock],["Lead time",data.lead_days+" days"]].map(([k,v])=>
        <div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>{data.description&&<p className="modal-copy">{data.description}</p>}</section>
      <section className="panel detail-section"><h2>Warehouse stock</h2><div className="table-scroll"><table><thead><tr><th>Warehouse</th><th>On hand</th><th>Status</th></tr></thead>
        <tbody>{data.inventory.map(r=><tr key={r.inventory_id}><td>{r.warehouse_name}</td><td>{r.quantity}</td><td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td></tr>)}</tbody></table></div>
        {!data.inventory.length&&<State empty="No warehouse stock has been recorded."/>}</section>
      <section className="panel detail-section"><h2>Recent movements</h2><div className="table-scroll"><table><thead><tr><th>Date</th><th>Warehouse</th><th>Type</th><th>Quantity</th><th>Reason</th></tr></thead>
        <tbody>{data.movements.map(m=><tr key={m.id}><td>{shortDate(m.occurred_at)}</td><td>{m.warehouse_name}</td><td>{m.kind}</td><td>{m.quantity}</td><td>{m.reason}</td></tr>)}</tbody></table></div>
        {!data.movements.length&&<State empty="No movements recorded."/>}</section>
      {modal==="edit"&&<EntityForm title="Edit product" endpoint="/products" specs={productSpecs(categories,suppliers)} initial={data} close={()=>setModal(null)}/>}
      {modal==="move"&&<MovementForm close={()=>setModal(null)} products={products} productId={id}/>}
    </>}
  </>;
}

