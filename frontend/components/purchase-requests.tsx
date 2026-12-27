"use client";
import { useState, type FormEvent } from "react";
import { Plus, ClipboardList, ArrowRight, Trash2 } from "lucide-react";
import { type Product, type Supplier, type Entity, send, shortDate } from "@/lib/api";
import { useData, useWorkspace } from "@/lib/workspace";
import { Badge, Field, Modal, State, statusTone } from "./ui";

type RequestRow = Entity & {number:string; warehouse_id:string; warehouse_name:string; reason:string; status:string;
  order_id:string|null; items:{id:string; product_id:string; product_name:string; quantity:number}[]};
export default function PurchaseRequests({onOrder}:{onOrder:(id:string)=>void}) {
  const {data:rows=[],error,loading}=useData<RequestRow[]>("/purchase-requests");
  const {data:products=[]}=useData<Product[]>("/products");
  const {data:suppliers=[]}=useData<Supplier[]>("/suppliers");
  const {warehouses,refresh,notify}=useWorkspace();
  const [creating,setCreating]=useState(false), [selected,setSelected]=useState(""), [converting,setConverting]=useState(false);
  const [warehouse,setWarehouse]=useState(""), [reason,setReason]=useState("");
  const [items,setItems]=useState([{product_id:"",quantity:1}]);
  const [supplier,setSupplier]=useState(""), [expected,setExpected]=useState(new Date(Date.now()+7*86400000).toISOString().slice(0,10));
  const [failure,setFailure]=useState(""), [busy,setBusy]=useState(false);
  const request=rows.find(r=>r.id===selected);
  function openCreate(){setFailure("");setWarehouse("");setReason("");setItems([{product_id:"",quantity:1}]);setCreating(true);}
  async function create(e:FormEvent) {
    e.preventDefault();setBusy(true);setFailure("");
    try{await send("/purchase-requests",{warehouse_id:warehouse,reason,items});refresh();notify("Purchase request submitted");setCreating(false);}
    catch(e){setFailure((e as Error).message);}finally{setBusy(false);}
  }
  async function convert(e:FormEvent) {
    e.preventDefault();if(!request)return;setBusy(true);setFailure("");
    try{const result=await send<RequestRow>("/purchase-requests/"+request.id+"/convert",{supplier_id:supplier,expected_date:expected});
      refresh();notify("Draft purchase order created");setConverting(false);setSelected("");if(result.order_id)onOrder(result.order_id);}
    catch(e){setFailure((e as Error).message);}finally{setBusy(false);}
  }
  async function cancel(){
    if(!request || !window.confirm("Cancel this purchase request?"))return;
    setBusy(true);setFailure("");
    try{await send("/purchase-requests/"+request.id+"/cancel",{});refresh();notify("Request cancelled");setSelected("");}
    catch(e){setFailure((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="panel">
    <div className="panel-header"><div><div className="section-kicker">REQUISITIONS</div><h2>Purchase requests</h2>
      <p>Review requested stock and convert requests to purchase orders.</p></div>
      <button className="btn primary" onClick={openCreate}><Plus size={16}/>New request</button></div>
    <State error={error} loading={loading&&!rows.length}/>
    <div className="table-scroll"><table className="data-table"><thead><tr><th>Request</th><th>Warehouse</th><th>Items</th><th>Created</th><th>Status</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><td><button className="product-cell cell-button" onClick={()=>{setSelected(r.id);setFailure("");}}>
        <span className="product-icon"><ClipboardList size={17}/></span><strong>{r.number}</strong></button></td>
        <td>{r.warehouse_name}</td><td>{r.items.reduce((sum,i)=>sum+i.quantity,0)} units</td><td>{r.created_at?shortDate(r.created_at):""}</td>
        <td><Badge tone={r.status==="Converted"?"green":statusTone(r.status)}>{r.status}</Badge></td></tr>)}</tbody></table></div>
    {!loading&&!rows.length&&<State empty="No purchase requests yet. Create one to start procurement."/>}
    {creating&&<Modal title="New purchase request" close={()=>setCreating(false)} wide><form onSubmit={create}>
      <div className="form-grid"><Field label="Warehouse"><select required value={warehouse} onChange={e=>setWarehouse(e.target.value)}>
        <option value="">Select warehouse…</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
        <Field label="Reason"><input required maxLength={250} value={reason} onChange={e=>setReason(e.target.value)} placeholder="e.g. Replenish stock"/></Field></div>
      <div className="form-subhead">Requested items</div>
      {items.map((item,i)=><div className="line-item" key={i}><select required value={item.product_id}
        onChange={e=>setItems(items.map((x,j)=>j===i?{...x,product_id:e.target.value}:x))}><option value="">Select product…</option>
        {products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select>
        <input aria-label="Quantity" required type="number" min="1" value={item.quantity} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,quantity:Number(e.target.value)}:x))}/>
        <button className="icon-button" type="button" disabled={items.length===1} aria-label="Remove item" onClick={()=>setItems(items.filter((_,j)=>i!==j))}><Trash2 size={16}/></button></div>)}
      <button className="btn secondary" type="button" onClick={()=>setItems([...items,{product_id:"",quantity:1}])}><Plus size={15}/>Add item</button>
      {failure&&<div className="form-error">{failure}</div>}
      <div className="modal-actions"><button className="btn secondary" type="button" onClick={()=>setCreating(false)}>Cancel</button>
        <button className="btn primary" disabled={busy}>Submit request</button></div></form></Modal>}
    {request&&!converting&&<Modal title={request.number} close={()=>setSelected("")} wide>
      <div className="detail-grid"><div><small>Warehouse</small><strong>{request.warehouse_name}</strong></div>
        <div><small>Status</small><Badge tone={statusTone(request.status)}>{request.status}</Badge></div></div>
      <p className="modal-copy">{request.reason}</p>
      <table><thead><tr><th>Product</th><th>Quantity</th></tr></thead><tbody>{request.items.map(i=><tr key={i.id}><td>{i.product_name}</td><td>{i.quantity}</td></tr>)}</tbody></table>
      {failure&&<div className="form-error">{failure}</div>}
      <div className="modal-actions wrap">{request.status==="Submitted"&&<>
        <button className="btn secondary" onClick={cancel} disabled={busy}>Cancel request</button>
        <button className="btn primary" onClick={()=>{setFailure("");setSupplier(products.find(p=>p.id===request.items[0]?.product_id)?.supplier_id||"");setConverting(true);}}>Convert to order <ArrowRight size={15}/></button></>}
        {request.order_id&&<button className="btn primary" onClick={()=>{setSelected("");onOrder(request.order_id!);}}>View order <ArrowRight size={15}/></button>}</div>
    </Modal>}
    {request&&converting&&<Modal title={"Convert "+request.number} close={()=>setConverting(false)}><form onSubmit={convert}>
      <div className="form-grid"><Field label="Supplier"><select required value={supplier} onChange={e=>setSupplier(e.target.value)}>
        <option value="">Select supplier…</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Expected delivery"><input required type="date" value={expected} onChange={e=>setExpected(e.target.value)}/></Field></div>
      {failure&&<div className="form-error">{failure}</div>}
      <div className="modal-actions"><button className="btn secondary" type="button" onClick={()=>setConverting(false)}>Back</button><button className="btn primary" disabled={busy}>Create draft</button></div>
    </form></Modal>}
  </section>;
}

