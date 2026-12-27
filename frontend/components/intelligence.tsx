"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { Sparkles, Send, Download, ChartNoAxesCombined, ClipboardList, ArrowRight } from "lucide-react";
import { api, send, shortDate, number, type Product, type Supplier, type ForecastView } from "@/lib/api";
import { useData, useWorkspace } from "@/lib/workspace";
import { Badge, Field, PageHeading, State } from "./ui";
import { OrderForm } from "./forms";

export function ForecastPage() {
  const {warehouses,refresh,notify}=useWorkspace();
  const {data:products=[]}=useData<Product[]>("/products");
  const {data:suppliers=[]}=useData<Supplier[]>("/suppliers");
  const [product,setProduct]=useState(""), [warehouse,setWarehouse]=useState(""), [horizon,setHorizon]=useState(30);
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [order,setOrder]=useState(false);
  useEffect(()=>{if(!product&&products.length)setProduct(products[0].id);},[products,product]);
  useEffect(()=>{if(!warehouse&&warehouses.length)setWarehouse(warehouses[0].id);},[warehouses,warehouse]);
  const {data,error:loadError,loading}=useData<ForecastView>(product&&warehouse?"/forecasts?product_id="+product+"&warehouse_id="+warehouse:null);
  const chart=useMemo(()=>data?[...data.history.slice(-30).map(x=>({day:x.day,actual:x.demand,predicted:null as number|null})),
    ...data.forecast.map(x=>({day:x.day,actual:null as number|null,predicted:x.demand}))]:[],[data]);
  async function generate(){
    setBusy(true);setError("");
    try{await send("/forecasts/generate",{product_id:product,warehouse_id:warehouse,horizon});refresh();notify("Forecast generated");}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <>
    <PageHeading title="Demand forecasting" subtitle="Explore measured demand, model performance and replenishment needs."/>
    <section className="panel"><div className="toolbar forecast-toolbar">
      <Field label="Product"><select value={product} onChange={e=>setProduct(e.target.value)}>{products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></Field>
      <Field label="Warehouse"><select value={warehouse} onChange={e=>setWarehouse(e.target.value)}>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
      <Field label="Horizon"><select value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>{[7,30,90].map(d=><option key={d} value={d}>{d} days</option>)}</select></Field>
      <button className="btn primary" disabled={!product||!warehouse||busy} onClick={generate}><ChartNoAxesCombined size={16}/>{busy?"Training…":"Generate forecast"}</button>
    </div></section>
    <State error={error||loadError} loading={loading&&!data}/>
    {data && <div className="intelligence-grid">
      <section className="panel"><div className="panel-header"><div><div className="section-kicker">DEMAND</div><h2>Actual and forecast</h2><p>Daily consumption and predicted units</p></div>
        {data.metrics&&<Badge tone="green">{data.metrics.method}</Badge>}</div>
        <div className="forecast-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{top:12,right:16,left:0,bottom:8}}>
          <defs><linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#28ad9b" stopOpacity=".3"/><stop offset="1" stopColor="#28ad9b" stopOpacity=".02"/></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4"/><XAxis dataKey="day" tickFormatter={shortDate} minTickGap={30} tick={{fontSize:11,fill:"var(--muted)"}}/>
          <YAxis tick={{fontSize:11,fill:"var(--muted)"}}/><Tooltip labelFormatter={v=>shortDate(String(v))}/>
          <Area dataKey="actual" stroke="#557da4" fill="#557da4" fillOpacity={.12} isAnimationActive={false}/>
          <Area dataKey="predicted" stroke="#239e8f" fill="url(#forecastFill)" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>
        {data.metrics&&<div className="metric-strip"><div><small>MAE</small><strong>{data.metrics.mae?.toFixed(2)??"—"}</strong></div>
          <div><small>RMSE</small><strong>{data.metrics.rmse?.toFixed(2)??"—"}</strong></div>
          <div><small>WAPE</small><strong>{data.metrics.wape==null?"—":(data.metrics.wape*100).toFixed(1)+"%"}</strong></div>
          <div><small>Trained</small><strong>{shortDate(data.metrics.trained_at)}</strong></div></div>}
        {!!data.comparison?.length && <div className="table-scroll model-comparison"><table><thead><tr><th>Method</th><th>MAE</th><th>RMSE</th><th>WAPE</th></tr></thead>
          <tbody>{data.comparison.map(m=><tr key={m.method}><td>{m.method}</td><td>{m.mae?.toFixed(2)??"—"}</td><td>{m.rmse?.toFixed(2)??"—"}</td><td>{m.wape==null?"—":(m.wape*100).toFixed(1)+"%"}</td></tr>)}</tbody></table></div>}
      </section>
      <section className="panel"><div className="panel-header"><div><div className="section-kicker">REPLENISHMENT</div><h2>Reorder recommendation</h2><p>Based on demand and incoming stock</p></div></div>
        <div className="recommend-number"><strong>{number(data.recommendation.quantity)}</strong><span>units to order</span></div>
        <div className="detail-grid single">{[["On hand",data.recommendation.stock],["Incoming",data.recommendation.incoming],["Daily demand",data.recommendation.daily_demand],
          ["Lead time",data.recommendation.lead_days+" days"],["Lead-time demand",data.recommendation.lead_demand],["Safety stock",data.recommendation.safety_stock],
          ["Reorder point",data.recommendation.reorder_point],["Target stock",data.recommendation.target]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
        <p className="modal-copy">When on-hand plus incoming stock is at or below the reorder point, the recommendation fills the gap to target stock.</p>
        <button className="btn primary" disabled={!data.recommendation.quantity} onClick={()=>setOrder(true)}><ClipboardList size={16}/>Create order</button>
      </section>
    </div>}
    {order&&data&&<OrderForm close={()=>setOrder(false)} products={products} suppliers={suppliers} initialProduct={product} initialWarehouse={warehouse} initialQty={data.recommendation.quantity}/>}
  </>;
}
const reportKinds=[["valuation","Inventory valuation"],["movements","Stock movements"],["consumption","Product consumption"],["warehouses","Warehouse performance"],
  ["suppliers","Supplier performance"],["orders","Purchase order history"],["dead-stock","Dead stock analysis"],["forecasts","Forecast reports"]];
export function ReportsPage() {
  const {warehouses,categories}=useWorkspace();
  const [kind,setKind]=useState("valuation"), [warehouse,setWarehouse]=useState(""), [category,setCategory]=useState("");
  const [start,setStart]=useState(""), [end,setEnd]=useState("");
  const query=new URLSearchParams();
  if(warehouse)query.set("warehouse_id",warehouse); if(category)query.set("category_id",category);
  if(start)query.set("start",start); if(end)query.set("end",end);
  const suffix=query.toString()?"?"+query.toString():"";
  const {data,error,loading}=useData<Record<string,string|number>[]>("/reports/"+kind+suffix);
  const headers=Object.keys(data?.[0]||{});
  return <>
    <PageHeading title="Reports" subtitle="Explore database-backed reports and download the results."/>
    <section className="panel"><div className="toolbar report-toolbar">
      <Field label="Report"><select value={kind} onChange={e=>setKind(e.target.value)}>{reportKinds.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Warehouse"><select value={warehouse} onChange={e=>setWarehouse(e.target.value)}><option value="">All warehouses</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
      <Field label="Category"><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="From"><input type="date" value={start} onChange={e=>setStart(e.target.value)}/></Field>
      <Field label="To"><input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></Field>
    </div><div className="toolbar secondary-toolbar"><span>Preview · up to 500 rows</span><div className="toolbar-actions">
      {["csv","xlsx","pdf"].map(f=><a className="btn small secondary" key={f} href={"/api/reports/"+kind+"/export/"+f+suffix}><Download size={15}/>{f.toUpperCase()}</a>)}</div></div>
      <State error={error} loading={loading&&!data}/><div className="table-scroll"><table className="data-table"><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{data?.map((r,i)=><tr key={i}>{headers.map(h=><td key={h}>{r[h]}</td>)}</tr>)}</tbody></table></div>
      {!loading&&!data?.length&&<State empty="No records match these filters."/>}
    </section>
  </>;
}
export function AssistantPage() {
  const [question,setQuestion]=useState(""), [messages,setMessages]=useState<{question:string;answer:string;interpretation:string;links:{label:string;href:string}[]}[]>([]);
  const {data:provider}=useData<{provider:string}>("/assistant/provider");
  const [busy,setBusy]=useState(false), [error,setError]=useState("");
  async function ask(q:string){
    if(!q.trim())return;
    setBusy(true);setError("");setQuestion("");
    try {const r=await api<{answer:string;interpretation:string;links:{label:string;href:string}[]}>("/assistant?q="+encodeURIComponent(q));
      setMessages(m=>[...m,{question:q,...r}]);}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  function submit(e:FormEvent){e.preventDefault();void ask(question);}
  return <><PageHeading title="Inventory assistant" subtitle="Ask questions about your workspace data."/>
    <section className="panel assistant-panel"><div className="assistant-intro"><span className="metric-icon teal"><Sparkles size={22}/></span>
      <h2>What would you like to know?</h2><p>{provider?.provider==="OpenAI"?"Questions are sent to OpenAI to select a workspace query.":"Answers use inventory and purchasing queries."}</p></div>
      {!messages.length&&<div className="suggestions">{["What is the total inventory value?","Which products should we reorder?","Which warehouse has the highest value?","Are any supplier deliveries delayed?"].map(q=>
        <button key={q} onClick={()=>ask(q)}>{q}<ArrowRight size={15}/></button>)}</div>}
      <div className="conversation">{messages.map((m,i)=><div key={i}><div className="question-bubble">{m.question}</div>
        <div className="answer-bubble"><Sparkles size={17}/><div>{m.answer}<div className="answer-links">{m.links.map(l=><Link key={l.href} href={l.href}>{l.label} <ArrowRight size={13}/></Link>)}</div><small>{m.interpretation}</small></div></div></div>)}</div>
      {error&&<div className="form-error">{error}</div>}
      <form className="ask-form" onSubmit={submit}><input required value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about inventory…"/>
        <button className="btn primary" disabled={busy}><Send size={16}/>{busy?"Working…":"Ask"}</button></form>
    </section>
  </>;
}

