"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { Camera, Plus, Trash2 } from "lucide-react";
import { send, type Product, type Supplier, type Warehouse } from "@/lib/api";
import { enqueueMovement } from "@/lib/offline";
import { useWorkspace } from "@/lib/workspace";
import { Field, Modal } from "./ui";
import { Button } from "./ui/button";

type FormValues = Record<string,string>;
type Option = {value:string; label:string};
export type Spec = {key:string; label:string; type?:"number"|"date"|"select"|"text"|"textarea"; options?:Option[]; optional?:boolean; step?:string; default?:string};
export function EntityForm({title, endpoint, specs, initial, close}: {
  title:string; endpoint:string; specs:Spec[]; initial?:{id:string} & object; close:()=>void;
}) {
  const {refresh,notify}=useWorkspace();
  const [values,setValues]=useState<FormValues>(()=>Object.fromEntries(specs.map(s=>[s.key,String((initial as Record<string,unknown>|undefined)?.[s.key] ?? s.default ?? "")])));
  const [error,setError]=useState(""), [busy,setBusy]=useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const body:Record<string,unknown>={};
    for(const s of specs) body[s.key]=s.type==="number"?Number(values[s.key]||0):s.type==="select" && s.optional && !values[s.key]?null:values[s.key];
    try {await send(endpoint+(initial?"/"+initial.id:""),body,initial?"PUT":"POST"); refresh(); notify(initial?"Changes saved":"Record created"); close();}
    catch(e){setError((e as Error).message);} finally{setBusy(false);}
  }
  return <Modal title={title} close={close} wide={specs.length>5}><form onSubmit={submit}>
    <div className="form-grid">{specs.map(s=><Field label={s.label} key={s.key}>
      {s.type==="select"?<select value={values[s.key]} required={!s.optional} onChange={e=>setValues({...values,[s.key]:e.target.value})}>
        <option value="">{s.optional?"None":"Select…"}</option>{s.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
      :s.type==="textarea"?<textarea value={values[s.key]} onChange={e=>setValues({...values,[s.key]:e.target.value})}/>
      :<input type={s.type||"text"} step={s.type==="number"?(s.step||"1"):undefined} min={s.type==="number"?"0":undefined}
         required={!s.optional} value={values[s.key]} onChange={e=>setValues({...values,[s.key]:e.target.value})}/>}
    </Field>)}</div>
    {error && <div className="form-error">{error}</div>}
    <div className="modal-actions"><Button type="button" variant="secondary" onClick={close}>Cancel</Button><Button disabled={busy}>{busy?"Saving…":"Save"}</Button></div>
  </form></Modal>;
}
export function MovementForm({close, productId="", transfer=false, products}: {close:()=>void; productId?:string; transfer?:boolean; products:Product[]}) {
  const {warehouses,refresh,notify}=useWorkspace();
  const [p,setP]=useState(productId), [w,setW]=useState(""), [dest,setDest]=useState("");
  const [kind,setKind]=useState("addition"), [qty,setQty]=useState(1), [reason,setReason]=useState("");
  const [error,setError]=useState(""), [busy,setBusy]=useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      if(!navigator.onLine) {
        if(transfer)throw new Error("Transfers require a connection. Record individual movements after reconnecting.");
        enqueueMovement({product_id:p,warehouse_id:w,quantity:qty,kind,reason});
        notify("Movement queued for synchronization");close();return;
      }
      await send(transfer?"/transfers":"/movements",transfer?{product_id:p,source_id:w,destination_id:dest,quantity:qty}:
        {product_id:p,warehouse_id:w,quantity:qty,kind,reason});
      refresh(); notify(transfer?"Stock transferred":"Stock movement recorded"); close();
    } catch(e){setError((e as Error).message);} finally{setBusy(false);}
  }
  return <Modal title={transfer?"Transfer stock":"Record stock movement"} close={close}><form onSubmit={submit}>
    <div className="form-grid">
      <Field label="Product"><select required value={p} onChange={e=>setP(e.target.value)}><option value="">Select product…</option>
        {products.map(x=><option key={x.id} value={x.id}>{x.sku} · {x.name}</option>)}</select></Field>
      <Field label={transfer?"From warehouse":"Warehouse"}><select required value={w} onChange={e=>setW(e.target.value)}><option value="">Select warehouse…</option>
        {warehouses.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      {transfer?<Field label="To warehouse"><select required value={dest} onChange={e=>setDest(e.target.value)}><option value="">Select warehouse…</option>
        {warehouses.filter(x=>x.id!==w).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>:
        <Field label="Movement type"><select value={kind} onChange={e=>setKind(e.target.value)}>
          {[["addition","Stock addition"],["consumption","Sales / consumption"],["damage","Damaged goods"],["adjustment_in","Adjustment in"],["adjustment_out","Adjustment out"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>}
      <Field label="Quantity"><input type="number" min="1" required value={qty} onChange={e=>setQty(Number(e.target.value))}/></Field>
      {!transfer && <Field label="Reason"><input required value={reason} maxLength={250} onChange={e=>setReason(e.target.value)} placeholder="e.g. Cycle count"/></Field>}
    </div>{error && <div className="form-error">{error}</div>}
    <div className="modal-actions"><button type="button" className="btn secondary" onClick={close}>Cancel</button><button className="btn primary" disabled={busy}>Record movement</button></div>
  </form></Modal>;
}
export function OrderForm({close,products, suppliers, initialProduct="", initialWarehouse="", initialQty=1}: {
  close:()=>void; products:Product[]; suppliers:Supplier[]; initialProduct?:string; initialWarehouse?:string; initialQty?:number;
}) {
  const {warehouses,refresh,notify}=useWorkspace();
  const [supplier,setSupplier]=useState(products.find(p=>p.id===initialProduct)?.supplier_id||"");
  const [warehouse,setWarehouse]=useState(initialWarehouse);
  const [date,setDate]=useState(new Date(Date.now()+7*86400000).toISOString().slice(0,10));
  const [items,setItems]=useState([{product_id:initialProduct,quantity:initialQty}]);
  const [error,setError]=useState(""), [busy,setBusy]=useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await send("/orders",{supplier_id:supplier,warehouse_id:warehouse,expected_date:date,
        items:items.map(i=>({...i,unit_cost:products.find(p=>p.id===i.product_id)?.cost||0}))});
      refresh(); notify("Purchase order created as draft"); close();
    } catch(e){setError((e as Error).message);} finally{setBusy(false);}
  }
  return <Modal title="Create purchase order" close={close} wide><form onSubmit={submit}>
    <div className="form-grid">
      <Field label="Supplier"><select required value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Select supplier…</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label="Receiving warehouse"><select required value={warehouse} onChange={e=>setWarehouse(e.target.value)}><option value="">Select warehouse…</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
      <Field label="Expected delivery"><input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></Field>
    </div>
    <div className="form-subhead">Order items</div>
    {items.map((item,index)=><div className="line-item" key={index}>
      <select required value={item.product_id} onChange={e=>setItems(items.map((x,i)=>i===index?{...x,product_id:e.target.value}:x))}>
        <option value="">Select product…</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select>
      <input type="number" min="1" required aria-label="Quantity" value={item.quantity} onChange={e=>setItems(items.map((x,i)=>i===index?{...x,quantity:Number(e.target.value)}:x))}/>
      <button type="button" className="icon-button" disabled={items.length===1} onClick={()=>setItems(items.filter((_,i)=>i!==index))} aria-label="Remove item"><Trash2 size={16}/></button>
    </div>)}
    <button className="btn secondary" type="button" onClick={()=>setItems([...items,{product_id:"",quantity:1}])}><Plus size={15}/>Add item</button>
    {error && <div className="form-error">{error}</div>}
    <div className="modal-actions"><button className="btn secondary" type="button" onClick={close}>Cancel</button><button className="btn primary" disabled={busy}>Create draft</button></div>
  </form></Modal>;
}
type Detector = {detect: (source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
export function Scanner({close, found}: {close:()=>void; found:(value:string)=>void}) {
  const video=useRef<HTMLVideoElement>(null);
  const [message,setMessage]=useState("Starting camera…"), [manual,setManual]=useState("");
  useEffect(()=>{
    let active=true, stream:MediaStream|undefined, timer:number|undefined;
    async function start() {
      try {
        const Constructor=(window as unknown as {BarcodeDetector?:new (o:object)=>Detector}).BarcodeDetector;
        if(!Constructor) {setMessage("Barcode scanning is unavailable in this browser. Enter the SKU below."); return;}
        const detector=new Constructor({formats:["qr_code","code_128","ean_13","ean_8","upc_a"]});
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});
        if(!active){stream.getTracks().forEach(t=>t.stop()); return;}
        if(video.current){video.current.srcObject=stream; await video.current.play();}
        setMessage("Position a barcode or QR code in the frame.");
        timer=window.setInterval(async ()=>{
          if(!video.current || video.current.readyState<2) return;
          try {const result=await detector.detect(video.current); if(result[0] && active){active=false; found(result[0].rawValue); close();}} catch {}
        },600);
      } catch {if(active) setMessage("Camera unavailable. Enter the SKU below.");}
    }
    void start(); return ()=>{active=false; if(timer) clearInterval(timer); stream?.getTracks().forEach(t=>t.stop());};
  },[close,found]);
  return <Modal title="Scan inventory barcode" close={close}><div className="scanner"><Camera size={18}/><span>{message}</span></div>
    <video className="scanner-video" ref={video} muted playsInline/>
    <form onSubmit={e=>{e.preventDefault(); found(manual); close();}}><Field label="Enter SKU or code"><input value={manual} required onChange={e=>setManual(e.target.value)}/></Field>
      <div className="modal-actions"><button className="btn primary">Find product</button></div></form></Modal>;
}

