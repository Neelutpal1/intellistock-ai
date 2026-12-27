"use client";
import { useState } from "react";
import Link from "next/link";
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { CircleDollarSign, Boxes, TriangleAlert, ClipboardCheck, ArrowUpRight, ArrowRight, Package, CalendarDays, Warehouse as WarehouseIcon, TrendingUp, TrendingDown } from "lucide-react";
import { useData, useWorkspace } from "@/lib/workspace";
import { type Dashboard as DashboardData, money, number, shortDate } from "@/lib/api";
import { Badge, State, statusTone } from "./ui";

const healthColors = ["#28ad9b","#e9ad4d","#df6a67"];
const palette = ["#21a697","#497eab","#86bfc1","#e2a74d","#788bb7","#b9a7c5"];
function ChartTip({active,payload,label,metric}:{active?:boolean; payload?:readonly {value?:number|string}[]; label?:string; metric:string}) {
  if (!active || !payload?.length) return null;
  const value=Number(payload[0].value || 0);
  return <div className="chart-tip"><small>{label?shortDate(label):""}</small><strong>{metric==="value"?money(value):number(value)+" units"}</strong></div>;
}
export default function Dashboard() {
  const [days,setDays]=useState(90), [warehouse,setWarehouse]=useState("");
  const [metric,setMetric]=useState<"value"|"consumption">("value");
  const [breakdown,setBreakdown]=useState("health");
  const {warehouses}=useWorkspace();
  const {data,error,loading}=useData<DashboardData>("/dashboard?days="+days+(warehouse?"&warehouse_id="+warehouse:""));
  const k=data?.kpis;
  const change=data && data.series.length>1 && data.series[0].value ? (data.series[data.series.length-1].value/data.series[0].value-1)*100 : null;
  const chartRows=breakdown==="health" ? ["Healthy","Low stock","Out of stock"].map((name,i)=>({name,value:data?.health[name]||0,color:healthColors[i]}))
    : breakdown==="category" ? (data?.categories||[]).map((x,i)=>({...x,color:palette[i%palette.length]}))
    : warehouses.filter(w=>!warehouse || w.id===warehouse).map((w,i)=>({name:w.name,value:w.value||0,color:palette[i%palette.length]}));
  const total=chartRows.reduce((s,x)=>s+x.value,0);
  return <>
    <div className="page-heading dashboard-heading"><div><div className="eyebrow"><span/> {data?.synthetic?"SYNTHETIC DEMO DATA":"LIVE WORKSPACE"}</div>
      <h1>Inventory overview</h1><p>Monitor stock health, demand and purchasing across your network.</p></div>
      <div className="heading-actions">
        <label className="select-wrap"><WarehouseIcon size={16}/><select aria-label="Filter warehouse" value={warehouse} onChange={e=>setWarehouse(e.target.value)}>
          <option value="">All warehouses</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        <label className="select-wrap"><CalendarDays size={16}/><select aria-label="Date range" value={days} onChange={e=>setDays(Number(e.target.value))}>
          <option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option></select></label>
      </div>
    </div>
    <State error={error} loading={loading&&!data}/>
    {data && k && <>
      <div className="kpi-grid">
        {[
          {label:"Inventory value",value:money(k.value,true),icon:CircleDollarSign,tone:"teal",note:"At purchase cost",href:"/reports"},
          {label:"Active products",value:number(k.products),icon:Boxes,tone:"blue",note:"Across "+number(k.warehouses)+" warehouses",href:"/inventory"},
          {label:"Low stock",value:number(k.low),icon:TriangleAlert,tone:"amber",note:number(k.out)+" out of stock",href:"/inventory?status=Low%20stock"},
          {label:"Pending approvals",value:number(k.pending),icon:ClipboardCheck,tone:"violet",note:"Orders awaiting review",href:"/procurement"}
        ].map(({label,value,icon:Icon,tone,note,href})=><Link className="kpi-card" href={href} key={label}>
          <div className="kpi-top"><span className={"metric-icon "+tone}><Icon size={20} strokeWidth={1.8}/></span><ArrowUpRight className="kpi-arrow" size={16}/></div>
          <div className="kpi-label">{label}</div><div className="kpi-value">{value}</div><div className="kpi-note">{note}</div>
        </Link>)}
      </div>
      <div className="dashboard-grid">
        <section className="panel trend-panel">
          <div className="panel-header"><div><div className="section-kicker">PERFORMANCE</div><h2>Inventory trends</h2>
            <p>Historical value and consumption</p></div>
            <div className="segment"><button className={metric==="value"?"selected":""} onClick={()=>setMetric("value")}>Value</button>
              <button className={metric==="consumption"?"selected":""} onClick={()=>setMetric("consumption")}>Consumption</button></div>
          </div>
          <div className="trend-summary"><strong>{metric==="value"?money(k.value,true):number(data.series.reduce((s,r)=>s+r.consumption,0))}</strong>
            {metric==="value" && change!==null && <span className={"change-pill "+(change<0?"negative-change":"")}>{change<0?<TrendingDown size={13}/>:<TrendingUp size={13}/>} {change>=0?"+":""}{change.toFixed(1)}%</span>}
            <span className="summary-label">{metric==="value"?"current value":"units in period"}</span></div>
          <div className="trend-chart"><ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.series} margin={{top:10,right:12,left:0,bottom:0}}>
              <defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#28ad9b" stopOpacity=".32"/>
                <stop offset="100%" stopColor="#28ad9b" stopOpacity=".025"/></linearGradient></defs>
              <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--grid)"/>
              <XAxis dataKey="date" tickFormatter={shortDate} axisLine={false} tickLine={false} tick={{fill:"var(--muted)",fontSize:11}} minTickGap={32} dy={8}/>
              <YAxis axisLine={false} tickLine={false} tick={{fill:"var(--muted)",fontSize:11}} width={62}
                tickFormatter={v=>metric==="value"?money(Number(v),true):number(Number(v))}/>
              <Tooltip content={<ChartTip metric={metric}/>} cursor={{stroke:"#5eaa9d",strokeDasharray:"4 4"}}/>
              <Area type="monotone" dataKey={metric} stroke="#239e8f" strokeWidth={2.5} fill="url(#areaFill)" isAnimationActive={false}/>
            </AreaChart></ResponsiveContainer></div>
        </section>
        <section className="panel health-panel">
          <div className="panel-header"><div><div className="section-kicker">DISTRIBUTION</div><h2>{breakdown==="health"?"Stock health":breakdown==="category"?"By category":"By warehouse"}</h2>
            <p>{breakdown==="health"?"Product locations by status":"Inventory value distribution"}</p></div>
            <select className="mini-select" aria-label="Distribution view" value={breakdown} onChange={e=>setBreakdown(e.target.value)}>
              <option value="health">Health</option><option value="category">Category</option><option value="warehouse">Warehouse</option></select>
          </div>
          <div className="donut-wrap"><ResponsiveContainer width="100%" height="100%">
            <PieChart><Pie data={chartRows.filter(x=>x.value>0)} dataKey="value" nameKey="name" innerRadius="69%" outerRadius="91%"
              paddingAngle={3} stroke="none" isAnimationActive={false}>{chartRows.filter(x=>x.value>0).map(x=><Cell key={x.name} fill={x.color}/>)}</Pie></PieChart>
          </ResponsiveContainer><div className="donut-center"><strong>{breakdown==="health"?number(total):money(total,true)}</strong><span>{breakdown==="health"?"locations":"value"}</span></div></div>
          <div className="legend">{chartRows.map(x=><div className="legend-row" key={x.name}><span><i style={{background:x.color}}/>{x.name}</span>
            <strong>{breakdown==="health"?number(x.value):money(x.value,true)}</strong></div>)}</div>
        </section>
      </div>
      <div className="lower-grid">
        <section className="panel table-panel"><div className="panel-header"><div><div className="section-kicker">ATTENTION</div><h2>Inventory watchlist</h2>
          <p>Locations that need replenishment</p></div><Link className="text-link" href="/inventory?status=Low%20stock">View inventory <ArrowRight size={15}/></Link></div>
          <div className="table-scroll"><table><thead><tr><th>Product</th><th>On hand</th><th>Status</th></tr></thead>
          <tbody>{data.watchlist.slice(0,5).map(r=><tr key={r.inventory_id}><td><Link className="product-cell" href={"/inventory?q="+encodeURIComponent(r.sku)}>
            <span className="product-icon"><Package size={17}/></span><span><strong>{r.name}</strong><small>{r.sku} · {r.warehouse_name}</small></span></Link></td>
            <td className="numeric">{number(r.quantity)}</td><td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td></tr>)}</tbody></table>
            {!data.watchlist.length && <div className="state">No low-stock locations.</div>}</div>
        </section>
        <section className="panel activity-panel"><div className="panel-header"><div><div className="section-kicker">PURCHASING</div><h2>Recent orders</h2>
          <p>Latest procurement activity</p></div><Link className="text-link" href="/procurement?create=1">Create order <ArrowRight size={15}/></Link></div>
          <div className="activity-list">{data.orders.slice(0,4).map(o=><Link href={"/procurement?order="+o.id} className="activity-row" key={o.id}>
            <span className="activity-icon"><ClipboardCheck size={17}/></span><span className="activity-text"><strong>{o.number}</strong><small>{o.supplier_name}</small></span>
            <Badge tone={statusTone(o.status)}>{o.status}</Badge></Link>)}
            {!data.orders.length && <div className="state">No purchase orders yet.</div>}</div>
        </section>
      </div>
      <section className="panel indicators"><div className="panel-header"><div><div className="section-kicker">OPERATING INDICATORS</div><h2>Demand outlook</h2></div></div>
        <div className="indicator-grid">{[["Consumption · 30 days",number(k.consumption_30d)+" units"],
          ["Predicted demand · 30 days",number(k.forecast_30d)+" units"],["Inventory turnover · 30 days",k.turnover_30d.toFixed(2)+"×"],
          ["Dead stock · 90 days",number(k.dead_stock)+" locations"]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      </section>
      <div className="workspace-foot"><span><i/> Database connected</span><span>IntelliStock AI · Inventory workspace</span></div>
    </>}
  </>;
}

