"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Plus, Search, ScanBarcode, Download, Upload, Package, Pencil, ArrowLeft, ArrowRight, ArrowLeftRight, Trash2, Eye } from "lucide-react";
import { api, money, number, shortDate, type Product, type Stock, type Movement } from "@/lib/api";
import { useData, useWorkspace } from "@/lib/workspace";
import { Badge, Field, Modal, PageHeading, State, statusTone } from "./ui";
import { EntityForm, MovementForm, Scanner, type Spec } from "./forms";

export function productSpecs(categories:{id:string;name:string}[], suppliers:{id:string;name:string}[]):Spec[] {
  return [
    {key:"sku",label:"SKU"},{key:"name",label:"Product name"},
    {key:"category_id",label:"Category",type:"select",options:categories.map(c=>({value:c.id,label:c.name}))},
    {key:"supplier_id",label:"Supplier",type:"select",optional:true,options:suppliers.map(s=>({value:s.id,label:s.name}))},
    {key:"cost",label:"Purchase cost",type:"number",step:"0.01",default:"0"},
    {key:"price",label:"Selling price",type:"number",step:"0.01",default:"0"},
    {key:"unit",label:"Unit",default:"unit"},{key:"lead_days",label:"Lead time (days)",type:"number",default:"7"},
    {key:"min_stock",label:"Minimum stock",type:"number",default:"10"},{key:"max_stock",label:"Maximum stock",type:"number",default:"100"},
    {key:"reorder_point",label:"Reorder point",type:"number",default:"20"},
    {key:"image_url",label:"Image URL",optional:true},{key:"description",label:"Description",type:"textarea",optional:true}
  ];
}
export function InventoryPage() {
  const params=useSearchParams();
  const {warehouses,categories,refresh,notify}=useWorkspace();
  const {data:products=[]}=useData<Product[]>("/products");
  const {data:suppliers=[]}=useData<{id:string;name:string}[]>("/suppliers");
  const [q,setQ]=useState(params.get("q")||""), [status,setStatus]=useState(params.get("status")||"");
  const [wh,setWh]=useState(""), [category,setCategory]=useState(""), [sort,setSort]=useState("name"), [direction,setDirection]=useState<"asc"|"desc">("asc"), [page,setPage]=useState(1);
  const [modal,setModal]=useState<"product"|"movement"|"scan"|"import"|"category"|null>(null);
  const [edit,setEdit]=useState<Product|undefined>(), [detail,setDetail]=useState<Stock|undefined>();
  const [moveProduct,setMoveProduct]=useState(""), [error,setError]=useState(""), [file,setFile]=useState<File|null>(null), [busy,setBusy]=useState(false);
  useEffect(()=>{setQ(params.get("q")||""); setStatus(params.get("status")||""); setPage(1);},[params]);
  const query=new URLSearchParams({q,status,warehouse_id:wh,category_id:category,sort,direction,page:String(page),size:"20"});
  const {data,error:loadError,loading}=useData<{items:Stock[];total:number}>("/inventory?"+query.toString());
  function filter(fn:()=>void){fn(); setPage(1);}
  function sortBy(key:string){setDirection(sort===key&&direction==="asc"?"desc":"asc");setSort(key);setPage(1);}
  async function remove(p:Product){
    if(!window.confirm("Delete this product? Products with transaction history cannot be deleted.")) return;
    try {await api("/products/"+p.id,{method:"DELETE"}); setDetail(undefined); refresh();notify("Product deleted");}
    catch(e){setError((e as Error).message);}
  }
  async function upload(){
    if(!file) return;
    const format=file.name.toLowerCase().endsWith(".xlsx")?"xlsx":"csv";
    setBusy(true);setError("");
    try {const result=await api<{imported:number}>("/inventory/import?format="+format,{method:"POST",body:await file.arrayBuffer()});
      refresh();notify(result.imported+" products imported");setModal(null);setFile(null);}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <>
    <PageHeading title="Inventory" subtitle="Manage your product catalog and stock across warehouses.">
      <button className="btn secondary" onClick={()=>{setMoveProduct("");setModal("movement");}}><ArrowLeftRight size={16}/>Stock movement</button>
      <button className="btn primary" onClick={()=>{setEdit(undefined);setModal("product");}}><Plus size={17}/>Add product</button>
    </PageHeading>
    <section className="panel">
      <div className="toolbar">
        <label className="input-search"><Search size={16}/><input placeholder="Search name or SKU" value={q} onChange={e=>filter(()=>setQ(e.target.value))}/></label>
        <select aria-label="Warehouse" value={wh} onChange={e=>filter(()=>setWh(e.target.value))}><option value="">All warehouses</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>
        <select aria-label="Category" value={category} onChange={e=>filter(()=>setCategory(e.target.value))}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="Stock status" value={status} onChange={e=>filter(()=>setStatus(e.target.value))}><option value="">All statuses</option>
          {["Healthy","Low stock","Out of stock"].map(s=><option key={s}>{s}</option>)}</select>
      </div>
      <div className="toolbar secondary-toolbar"><span>{number(data?.total||0)} stock locations</span><div className="toolbar-actions">
        <button className="btn small secondary" onClick={()=>setModal("scan")}><ScanBarcode size={15}/>Scan</button>
        <button className="btn small secondary" onClick={()=>{setError("");setModal("import");}}><Upload size={15}/>Import</button>
        <a className="btn small secondary" href="/api/inventory/export/csv"><Download size={15}/>CSV</a>
        <a className="btn small secondary" href="/api/inventory/export/xlsx"><Download size={15}/>Excel</a>
        <button className="btn small secondary" onClick={()=>setModal("category")}><Plus size={15}/>Category</button>
      </div></div>
      <State error={loadError} loading={loading&&!data}/>
      <div className="table-scroll"><table className="data-table"><thead><tr>
        <th><button onClick={()=>sortBy("name")}>Product</button></th><th>Category</th><th>Warehouse</th>
        <th><button onClick={()=>sortBy("quantity")}>On hand</button></th><th>Status</th><th><button onClick={()=>sortBy("value")}>Value</button></th><th/>
      </tr></thead><tbody>{data?.items.map(r=><tr key={r.inventory_id}>
        <td><button className="product-cell cell-button" onClick={()=>{setError("");setDetail(r);}}><span className="product-icon"><Package size={17}/></span>
          <span><strong>{r.name}</strong><small>{r.sku}</small></span></button></td>
        <td>{r.category_name}</td><td>{r.warehouse_name}</td><td className="numeric">{number(r.quantity)}</td>
        <td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td><td className="numeric">{money(r.value)}</td>
        <td><button className="icon-button" aria-label={"Details for "+r.name} onClick={()=>{setError("");setDetail(r);}}><Eye size={17}/></button></td>
      </tr>)}</tbody></table></div>
      {!loading && data?.items.length===0 && <State empty="No matching stock locations."/>}
      <div className="pagination"><span>Page {page} of {Math.max(1,Math.ceil((data?.total||0)/20))}</span>
        <button className="btn small secondary" disabled={page===1} onClick={()=>setPage(page-1)}><ArrowLeft size={15}/>Previous</button>
        <button className="btn small secondary" disabled={page*20>=(data?.total||0)} onClick={()=>setPage(page+1)}>Next<ArrowRight size={15}/></button></div>
    </section>
    {modal==="product" && <EntityForm title={edit?"Edit product":"Add product"} endpoint="/products" specs={productSpecs(categories,suppliers)} initial={edit} close={()=>setModal(null)}/>}
    {modal==="category" && <EntityForm title="Add category" endpoint="/categories" specs={[{key:"name",label:"Category name"}]} close={()=>setModal(null)}/>}
    {modal==="movement" && <MovementForm products={products} productId={moveProduct} close={()=>setModal(null)}/>}
    {modal==="scan" && <Scanner close={()=>setModal(null)} found={v=>{setQ(v);setPage(1);}}/>}
    {modal==="import" && <Modal title="Import products" close={()=>setModal(null)}><p className="modal-copy">Upload a CSV or Excel file with sku, name, category, cost and price columns. Category names must already exist.</p>
      <Field label="Product file"><input type="file" accept=".csv,.xlsx" onChange={e=>setFile(e.target.files?.[0]||null)}/></Field>
      {error && <div className="form-error">{error}</div>}<div className="modal-actions"><button className="btn primary" disabled={!file||busy} onClick={upload}>{busy?"Importing…":"Import products"}</button></div></Modal>}
    {detail && <Modal title="Product details" close={()=>setDetail(undefined)} wide>
      <div className="detail-title"><span className="product-icon large"><Package size={23}/></span><div><h3>{detail.name}</h3><p>{detail.sku} · {detail.category_name}</p></div></div>
      <div className="detail-grid">{[["Warehouse",detail.warehouse_name],["On hand",String(detail.quantity)],["Purchase cost",money(detail.cost)],["Selling price",money(detail.price)],["Reorder point",String(detail.reorder_point)],["Lead time",detail.lead_days+" days"]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions wrap"><button className="btn danger" onClick={()=>remove(detail)}><Trash2 size={15}/>Delete</button>
        <Link className="btn secondary" href={"/inventory/"+detail.id} onClick={()=>setDetail(undefined)}>Product page</Link>
        <button className="btn secondary" onClick={()=>{setEdit(detail);setDetail(undefined);setModal("product");}}><Pencil size={15}/>Edit</button>
        <button className="btn primary" onClick={()=>{setMoveProduct(detail.id);setDetail(undefined);setModal("movement");}}>Record movement</button></div>
    </Modal>}
  </>;
}
export function MovementPage() {
  const {warehouses}=useWorkspace();
  const {data:products=[]}=useData<Product[]>("/products");
  const [wh,setWh]=useState(""), [modal,setModal]=useState<"move"|"transfer"|null>(null);
  const {data,error,loading}=useData<Movement[]>("/movements"+(wh?"?warehouse_id="+wh:""));
  return <>
    <PageHeading title="Stock movements" subtitle="Review the latest changes and transfer stock between warehouses.">
      <button className="btn secondary" onClick={()=>setModal("transfer")}><ArrowLeftRight size={16}/>Transfer</button>
      <button className="btn primary" onClick={()=>setModal("move")}><Plus size={16}/>Record movement</button>
    </PageHeading>
    <section className="panel"><div className="toolbar"><select value={wh} onChange={e=>setWh(e.target.value)} aria-label="Warehouse"><option value="">All warehouses</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>
      <a className="btn secondary" href={"/api/reports/movements/export/csv"+(wh?"?warehouse_id="+wh:"")}><Download size={16}/>Export history</a></div>
      <State error={error} loading={loading&&!data}/><div className="table-scroll"><table className="data-table"><thead><tr><th>Date</th><th>Product</th><th>Warehouse</th><th>Type</th><th>Quantity</th><th>Reason</th></tr></thead>
      <tbody>{data?.map(m=><tr key={m.id}><td>{shortDate(m.occurred_at)}</td><td><strong>{m.product_name}</strong></td><td>{m.warehouse_name}</td>
        <td className="capitalize">{m.kind.replaceAll("_"," ")}</td><td className={m.quantity>0?"positive":"negative"}>{m.quantity>0?"+":""}{number(m.quantity)}</td><td>{m.reason}</td></tr>)}</tbody></table></div>
      {!loading && !data?.length && <State empty="No stock movements found."/>}</section>
    {modal && <MovementForm close={()=>setModal(null)} products={products} transfer={modal==="transfer"}/>}
  </>;
}

