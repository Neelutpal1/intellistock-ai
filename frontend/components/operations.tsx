"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Warehouse as WarehouseIcon, Truck, Plus, Pencil, ClipboardList, Download, PackageCheck } from "lucide-react";
import { type Warehouse, type Supplier, type Product, type Order, type Alert, money, number, shortDate, send } from "@/lib/api";
import { useData, useWorkspace } from "@/lib/workspace";
import { Badge, Field, Modal, PageHeading, State, statusTone } from "./ui";
import { EntityForm, OrderForm, type Spec } from "./forms";

const warehouseSpecs:Spec[]=[{key:"name",label:"Warehouse name"},{key:"location",label:"Location",optional:true},
  {key:"capacity",label:"Capacity (units)",type:"number",default:"0"}];
const supplierSpecs:Spec[]=[{key:"name",label:"Supplier name"},{key:"contact",label:"Contact person",optional:true},
  {key:"email",label:"Email",optional:true},{key:"phone",label:"Phone",optional:true},{key:"address",label:"Address",optional:true},
  {key:"lead_days",label:"Average lead time (days)",type:"number",default:"7"},{key:"rating",label:"Rating (0–5)",type:"number",step:"0.1",default:"0"}];
export function DirectoryPage({kind}:{kind:"warehouses"|"suppliers"}) {
  const isWh=kind==="warehouses", {data,error,loading}=useData<(Warehouse|Supplier)[]>("/"+kind);
  const [editing,setEditing]=useState<{id:string}|null>(null);
  const [open,setOpen]=useState(false);
  return <>
    <PageHeading title={isWh?"Warehouses":"Suppliers"} subtitle={isWh?"Track capacity and stock value across your distribution network.":"Manage supplier contacts, lead times and performance."}>
      <button className="btn primary" onClick={()=>{setEditing(null);setOpen(true);}}><Plus size={17}/>Add {isWh?"warehouse":"supplier"}</button></PageHeading>
    <State error={error} loading={loading&&!data}/>
    <div className="directory-grid">{data?.map(row=><section className="panel directory-card" key={row.id}>
      <div className="directory-top"><span className="metric-icon teal">{isWh?<WarehouseIcon size={21}/>:<Truck size={21}/>}</span>
        <button className="icon-button" aria-label={"Edit "+row.name} onClick={()=>{setEditing(row);setOpen(true);}}><Pencil size={16}/></button></div>
      <h2>{row.name}</h2><p>{isWh?(row as Warehouse).location:(row as Supplier).contact||"Supplier directory"}</p>
      <div className="directory-stats">{isWh?<>
        <div><small>Stock units</small><strong>{number((row as Warehouse).units||0)}</strong></div>
        <div><small>Stock value</small><strong>{money((row as Warehouse).value||0,true)}</strong></div>
      </>:<><div><small>Lead time</small><strong>{(row as Supplier).lead_days} days</strong></div>
        <div><small>Rating</small><strong>{(row as Supplier).rating.toFixed(1)} / 5</strong></div></>}</div>
      {isWh?<div className="capacity"><span>Capacity <b>{number((row as Warehouse).capacity)} units</b></span>
        <div><i style={{width:Math.min(100,((row as Warehouse).units||0)/Math.max(1,(row as Warehouse).capacity)*100)+"%"}}/></div></div>:
        <div className="directory-contact">{(row as Supplier).email||"No email recorded"}</div>}
    </section>)}</div>
    {!loading && !data?.length && <State empty="No records yet."/>}
    {open && <EntityForm title={(editing?"Edit ":"Add ")+(isWh?"warehouse":"supplier")} endpoint={"/"+kind}
      specs={isWh?warehouseSpecs:supplierSpecs} initial={editing||undefined} close={()=>setOpen(false)}/>}
  </>;
}
export function ProcurementPage() {
  const params=useSearchParams();
  const {data:orders=[],error,loading}=useData<Order[]>("/orders");
  const {data:products=[]}=useData<Product[]>("/products");
  const {data:suppliers=[]}=useData<Supplier[]>("/suppliers");
  const {refresh,notify}=useWorkspace();
  const [creating,setCreating]=useState(false), [selected,setSelected]=useState(""), [filter,setFilter]=useState("");
  const [actionError,setActionError]=useState(""), [busy,setBusy]=useState(false);
  const [item,setItem]=useState(""), [qty,setQty]=useState(1);
  useEffect(()=>{setSelected(params.get("order")||"");},[params]);
  const order=orders.find(o=>o.id===selected);
  async function act(action:string) {
    if(!order)return;
    setBusy(true);setActionError("");
    try {await send("/orders/"+order.id+"/action",{action});refresh();notify("Order updated");}
    catch(e){setActionError((e as Error).message);}finally{setBusy(false);}
  }
  async function receive(){
    if(!order)return;
    setBusy(true);setActionError("");
    try {await send("/orders/"+order.id+"/receive",{item_id:item,quantity:qty});refresh();notify("Goods received and stock updated");setItem("");setQty(1);}
    catch(e){setActionError((e as Error).message);}finally{setBusy(false);}
  }
  const actions:Record<string,[string,string][]>={"Draft":[["submit","Submit for approval"],["cancel","Cancel order"]],
    "Pending Approval":[["approve","Approve"],["reject","Reject"]],"Approved":[["order","Mark ordered"],["cancel","Cancel order"]],
    "Ordered":[["cancel","Cancel order"]]};
  const filtered=orders.filter(o=>!filter||o.status===filter);
  return <>
    <PageHeading title="Procurement" subtitle="Manage purchase orders from draft through goods receipt.">
      <button className="btn primary" onClick={()=>setCreating(true)}><Plus size={17}/>Create order</button></PageHeading>
    <section className="panel"><div className="toolbar"><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Order status">
      <option value="">All statuses</option>{["Draft","Pending Approval","Approved","Rejected","Ordered","Partially Received","Received","Cancelled"].map(s=><option key={s}>{s}</option>)}</select>
      <span className="toolbar-count">{number(filtered.length)} orders</span></div>
      <State error={error} loading={loading&&!orders.length}/><div className="table-scroll"><table className="data-table"><thead><tr><th>Order</th><th>Supplier</th><th>Warehouse</th><th>Expected</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>{filtered.map(o=><tr key={o.id}><td><button className="product-cell cell-button" onClick={()=>{setActionError("");setSelected(o.id);}}>
        <span className="product-icon"><ClipboardList size={17}/></span><strong>{o.number}</strong></button></td>
        <td>{o.supplier_name}</td><td>{o.warehouse_name}</td><td>{shortDate(o.expected_date)}</td><td>{money(o.total)}</td>
        <td><Badge tone={statusTone(o.status)}>{o.status}</Badge></td></tr>)}</tbody></table></div>
      {!loading&&!filtered.length&&<State empty="No matching purchase orders."/>}
    </section>
    {creating&&<OrderForm close={()=>setCreating(false)} products={products} suppliers={suppliers}/>}
    {order&&<Modal title={order.number} close={()=>setSelected("")} wide>
      <div className="detail-grid"><div><small>Supplier</small><strong>{order.supplier_name}</strong></div>
        <div><small>Warehouse</small><strong>{order.warehouse_name}</strong></div><div><small>Status</small><Badge tone={statusTone(order.status)}>{order.status}</Badge></div>
        <div><small>Expected delivery</small><strong>{order.expected_date}</strong></div><div><small>Order total</small><strong>{money(order.total)}</strong></div></div>
      <div className="table-scroll"><table><thead><tr><th>Product</th><th>Ordered</th><th>Received</th><th>Unit cost</th></tr></thead>
        <tbody>{order.items.map(i=><tr key={i.id}><td>{i.product_name}</td><td>{i.quantity}</td><td>{i.received}</td><td>{money(i.unit_cost)}</td></tr>)}</tbody></table></div>
      {["Ordered","Partially Received"].includes(order.status)&&<div className="receive-form"><h3>Receive goods</h3>
        <div className="form-grid"><Field label="Order item"><select value={item} onChange={e=>setItem(e.target.value)}><option value="">Select item…</option>
          {order.items.filter(i=>i.received<i.quantity).map(i=><option key={i.id} value={i.id}>{i.product_name} ({i.quantity-i.received} remaining)</option>)}</select></Field>
          <Field label="Quantity"><input type="number" min="1" value={qty} onChange={e=>setQty(Number(e.target.value))}/></Field></div>
        <button className="btn primary" disabled={!item||busy} onClick={receive}><PackageCheck size={16}/>Receive stock</button></div>}
      {actionError&&<div className="form-error">{actionError}</div>}
      <div className="modal-actions wrap"><a className="btn secondary" href={"/api/orders/"+order.id+"/pdf"}><Download size={16}/>PDF</a>
        {(actions[order.status]||[]).map(([a,l])=><button key={a} className={"btn "+(["cancel","reject"].includes(a)?"secondary":"primary")} disabled={busy} onClick={()=>act(a)}>{l}</button>)}</div>
    </Modal>}
  </>;
}
export function AlertsPage() {
  const {data,error,loading}=useData<Alert[]>("/alerts");
  const {refresh,notify}=useWorkspace();
  const [unread,setUnread]=useState(false), [actionError,setActionError]=useState("");
  async function read(id:string){
    try{await send("/alerts/"+id+"/read",{});refresh();notify("Alert marked as read");}
    catch(e){setActionError((e as Error).message);}
  }
  const rows=(data||[]).filter(a=>!unread||!a.read);
  return <><PageHeading title="Alerts" subtitle="Review stock signals and unusual demand events."/>
    <section className="panel"><div className="toolbar"><select value={unread?"unread":"all"} onChange={e=>setUnread(e.target.value==="unread")} aria-label="Alert filter">
      <option value="all">All alerts</option><option value="unread">Unread only</option></select></div>
      <State error={error||actionError} loading={loading&&!data}/>
      {rows.map(a=><div className="alert-row" key={a.id}><div><strong>{a.product_name}</strong><p>{a.explanation}</p>
        <small>{a.warehouse_name} · {a.created_at?shortDate(a.created_at):""}</small></div>
        <Badge tone={statusTone(a.severity)}>{a.severity}</Badge>{!a.read&&<button className="btn small secondary" onClick={()=>read(a.id)}>Mark read</button>}</div>)}
      {!loading&&!rows.length&&<State empty="No alerts to display."/>}
    </section></>;
}

