const icons = {
  overview:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/>',
  inventory:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9"/>',
  forecasting:'<path d="M3 19h18M5 15l5-5 4 3 7-9M16 4h5v5"/>',
  procurement:'<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M9 11h6M9 15h6"/>',
  alerts:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  reports:'<path d="M4 20h16M7 16v-5M12 16V5M17 16V8"/>',
  value:'<circle cx="12" cy="12" r="9"/><path d="M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v12"/>',
  warning:'<path d="m12 3 10 18H2L12 3Zm0 6v5m0 3v1"/>',
  box:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8M12 13v9"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  theme:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>'
};
const icon = key => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[key]||icons.box)+'</svg>';
const pages = [
  ["overview","Overview"],["inventory","Inventory"],["forecasting","Forecasting"],
  ["procurement","Procurement"],["reports","Reports"],["alerts","Alerts"]
];
const state = {page:"overview",warehouse:"",category:"",period:90,metric:"value",search:"",sort:"name",desc:false,pageIndex:0,location:""};
let data;
const $ = id => document.getElementById(id);
const esc = value => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = n => new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(n||0);
const money = (n,compact=false) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:compact?1:0,notation:compact?"compact":"standard"}).format(n||0);
const day = s => new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
const warehouseName = id => data.warehouses.find(w=>w.id===id)?.name||"Warehouse";
const filteredStock = () => data.inventory.filter(r=>(!state.warehouse||r.warehouse_id===state.warehouse));
const statusClass = s => s==="Healthy"||s==="Received"||s==="Approved"?"":s==="Out of stock"||s==="Critical"?"danger":s==="Low stock"||s==="Pending Approval"||s==="High"?"warn":"neutral";
const badge = s => '<span class="badge '+statusClass(s)+'">'+esc(s)+'</span>';
const option = (v,label,selected) => '<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(label)+'</option>';
function warehouseSelect() {
  return '<select aria-label="Filter warehouse" data-filter="warehouse">'+option("","All warehouses",state.warehouse)+
    data.warehouses.map(w=>option(w.id,w.name,state.warehouse)).join("")+'</select>';
}
function heading(kicker,title,subtitle,controls="") {
  return '<section class="heading"><div><div class="eyebrow">'+esc(kicker)+'</div><h1>'+esc(title)+
    '</h1><p class="sub">'+esc(subtitle)+'</p></div><div class="controls">'+controls+'</div></section>';
}
function panelHead(kicker,title,sub="",actions="") {
  return '<div class="panel-head"><div><div class="kicker">'+esc(kicker)+'</div><h2>'+esc(title)+
    '</h2>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>'+actions+'</div>';
}
function chart(points,field,format) {
  if(!points.length)return '<div class="empty">No data for this selection.</div>';
  const width=640,height=220,left=58,right=14,top=12,bottom=30;
  const max=Math.max(1,...points.map(p=>p[field]))*1.08;
  const x=i=>left+i*(width-left-right)/Math.max(1,points.length-1);
  const y=v=>top+(1-v/max)*(height-top-bottom);
  const line=points.map((p,i)=>(i?"L":"M")+x(i).toFixed(2)+" "+y(p[field]).toFixed(2)).join(" ");
  const grid=Array.from({length:5},(_,i)=>{
    const value=max*i/4,py=y(value);
    return '<line class="chart-grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+py+'" y2="'+py+'"/>'+
      '<text class="chart-label" x="'+(left-7)+'" y="'+(py+3)+'" text-anchor="end">'+esc(format(value,true))+'</text>';
  }).join("");
  const labels=[0,.25,.5,.75,1].map(f=>{
    const i=Math.round(f*(points.length-1));
    return '<text class="chart-label" x="'+x(i)+'" y="'+(height-7)+'" text-anchor="'+(f===0?"start":f===1?"end":"middle")+'">'+day(points[i].day)+'</text>';
  }).join("");
  const id="gradient-"+Math.random().toString(36).slice(2,8);
  return '<div class="chart" data-chart="'+field+'"><svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(field)+' trend">'+
    '<defs><linearGradient id="'+id+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#24aa98" stop-opacity=".32"/><stop offset="1" stop-color="#24aa98" stop-opacity=".02"/></linearGradient></defs>'+
    grid+'<path d="'+line+' L'+x(points.length-1)+' '+(height-bottom)+' L'+left+' '+(height-bottom)+' Z" fill="url(#'+id+')"/>'+
    '<path d="'+line+'" fill="none" stroke="#24aa98" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"/>'+labels+
    '</svg><div class="chart-tip"></div></div>';
}
function bindChart(points,field,format) {
  const el=document.querySelector("[data-chart]");
  if(!el)return;
  const tip=el.querySelector(".chart-tip");
  el.addEventListener("pointermove",e=>{
    const rect=el.querySelector("svg").getBoundingClientRect();
    const fraction=Math.max(0,Math.min(1,((e.clientX-rect.left)/rect.width*640-58)/568));
    const p=points[Math.round(fraction*(points.length-1))];
    if(!p)return;
    tip.textContent=day(p.day)+" · "+format(p[field]);
    tip.style.left=Math.max(12,Math.min(88,fraction*100))+"%";
    tip.style.top="35%"; tip.style.display="block";
  });
  el.addEventListener("pointerleave",()=>tip.style.display="none");
}
function historyPoints() {
  const warehouses=data.warehouses.filter(w=>!state.warehouse||w.id===state.warehouse);
  const daily=warehouses[0].history.slice(-state.period).map(p=>({day:p.day,value:0,consumption:0}));
  warehouses.forEach(w=>w.history.slice(-state.period).forEach((p,i)=>{
    daily[i].value+=p.value; daily[i].consumption+=p.consumption;
  }));
  const step=Math.max(1,Math.ceil(daily.length/55)),points=[];
  for(let i=0;i<daily.length;i+=step) {
    const group=daily.slice(i,i+step);
    points.push({day:group[group.length-1].day,value:group[group.length-1].value,
      consumption:group.reduce((s,p)=>s+p.consumption,0)});
  }
  return points;
}
function metricCard(label,value,note,ico,tone="") {
  return '<div class="metric"><div class="metric-top"><span class="metric-icon '+tone+'">'+icon(ico)+
    '</span><span aria-hidden="true">↗</span></div><div class="metric-label">'+esc(label)+
    '</div><div class="metric-value">'+esc(value)+'</div><div class="metric-note">'+esc(note)+'</div></div>';
}
function stockTable(rows,compact=false) {
  if(!rows.length)return '<div class="empty">No inventory matches this selection.</div>';
  return '<div class="table-wrap"><table><thead><tr><th>Product</th>'+(compact?'':'<th>Warehouse</th><th>Category</th>')+
    '<th>On hand</th><th>Status</th>'+(compact?'':'<th>Value</th>')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr><td><button class="row-link" data-product="'+esc(r.inventory_id)+'"><span class="mini-icon">'+icon("box")+
      '</span><span>'+esc(r.name)+'<small>'+esc(r.sku)+(compact?' · '+esc(r.warehouse_name):'')+'</small></span></button></td>'+
      (compact?'':'<td>'+esc(r.warehouse_name)+'</td><td>'+esc(r.category_name)+'</td>')+
      '<td>'+num(r.quantity)+'</td><td>'+badge(r.status)+'</td>'+(compact?'':'<td>'+money(r.value)+'</td>')+'</tr>').join("")+
    '</tbody></table></div>';
}
function orderTable(orders,compact=false) {
  if(!orders.length)return '<div class="empty">No matching purchase orders.</div>';
  return '<div class="table-wrap"><table><thead><tr><th>Order</th>'+(compact?'':'<th>Supplier</th><th>Warehouse</th>')+
    '<th>Status</th>'+(compact?'':'<th>Total</th>')+'</tr></thead><tbody>'+orders.map(o=>
    '<tr><td><button class="row-link" data-order="'+esc(o.id)+'"><span class="mini-icon">'+icon("procurement")+
    '</span><span>'+esc(o.number)+'<small>'+esc(compact?o.supplier_name:o.expected_date)+'</small></span></button></td>'+
    (compact?'':'<td>'+esc(o.supplier_name)+'</td><td>'+esc(o.warehouse_name)+'</td>')+
    '<td>'+badge(o.status)+'</td>'+(compact?'':'<td>'+money(o.total)+'</td>')+'</tr>').join("")+'</tbody></table></div>';
}
function overview() {
  const stock=filteredStock(),total=stock.reduce((s,r)=>s+r.value,0);
  const counts=["Healthy","Low stock","Out of stock"].map(s=>stock.filter(r=>r.status===s).length);
  const orders=data.orders.filter(o=>!state.warehouse||o.warehouse_id===state.warehouse);
  const points=historyPoints(), field=state.metric,fmt=field==="value"?money:num;
  const period='<select aria-label="Date range" data-filter="period">'+[30,90,365].map(n=>
    option(String(n),n===365?"Last year":"Last "+n+" days",String(state.period))).join("")+'</select>';
  const segments='<div class="segment" aria-label="Trend metric">'+["value","consumption"].map(m=>
    '<button data-metric="'+m+'" aria-pressed="'+(m===field)+'">'+(m==="value"?"Value":"Consumption")+'</button>').join("")+'</div>';
  const colors=["#24aa98","#e6ad4b","#dc6868"];
  let at=0;
  const arcs=counts.map((n,i)=>{const start=at;at+=stock.length?n/stock.length*100:0;return colors[i]+" "+start+"% "+at+"%";}).join(",");
  const watch=stock.filter(r=>r.status!=="Healthy").sort((a,b)=>a.quantity-b.quantity).slice(0,5);
  return heading("Synthetic portfolio workspace","Inventory overview","Monitor stock health, demand and purchasing across your network.",warehouseSelect()+period)+
    '<div class="metrics">'+metricCard("Inventory value",money(total,true),"At purchase cost","value")+
    metricCard("Active products",num(new Set(stock.map(r=>r.id)).size),"Across "+(state.warehouse?1:data.warehouses.length)+" warehouses","box","blue")+
    metricCard("Low stock",num(counts[1]),num(counts[2])+" out of stock","warning","amber")+
    metricCard("Pending approvals",num(orders.filter(o=>o.status==="Pending Approval").length),"Orders awaiting review","procurement","purple")+'</div>'+
    '<div class="grid"><section class="panel">'+panelHead("Performance","Inventory trends","Historical value and consumption",segments)+
    '<div class="trend-number">'+(field==="value"?money(total,true):num(points.reduce((s,p)=>s+p.consumption,0))+" units")+
    '</div><p class="muted">'+(field==="value"?"Current value":"Consumption in period")+'</p>'+chart(points,field,fmt)+'</section>'+
    '<section class="panel">'+panelHead("Distribution","Stock health","Locations by current stock status")+
    '<div class="donut-wrap"><div class="donut" style="background:conic-gradient('+(stock.length?arcs:"#a4b5bd 0% 100%")+')"><div class="donut-center">'+
    num(stock.length)+'<small>Locations</small></div></div></div><div class="legend">'+["Healthy","Low stock","Out of stock"].map((s,i)=>
    '<div class="legend-row"><span class="dot" style="background:'+colors[i]+'"></span>'+s+'<b>'+num(counts[i])+'</b></div>').join("")+
    '</div></section></div><div class="lower"><section class="panel">'+panelHead("Attention","Inventory watchlist","Locations that need replenishment",
      '<a class="text-btn" href="#inventory">View inventory →</a>')+stockTable(watch,true)+'</section><section class="panel">'+
    panelHead("Purchasing","Recent orders","Latest procurement activity",'<a class="text-btn" href="#procurement">View orders →</a>')+
    orderTable(orders.slice(0,5),true)+'</section></div>';
}
function inventory() {
  const categories=[...new Set(data.inventory.map(r=>r.category_name))].sort();
  const rows=filteredStock().filter(r=>(!state.category||r.category_name===state.category)&&
    (r.name+" "+r.sku).toLowerCase().includes(state.search.toLowerCase()));
  rows.sort((a,b)=>String(a[state.sort]).localeCompare(String(b[state.sort]),undefined,{numeric:true})*(state.desc?-1:1));
  const size=15,pagesCount=Math.max(1,Math.ceil(rows.length/size));
  state.pageIndex=Math.min(state.pageIndex,pagesCount-1);
  const controls=warehouseSelect()+'<select aria-label="Category" data-filter="category">'+option("","All categories",state.category)+
    categories.map(c=>option(c,c,state.category)).join("")+'</select>';
  return heading("Workspace","Inventory","Browse stock balances across products and warehouses.",controls)+
    '<section class="panel">'+panelHead("Catalog","Stock locations","Select a product to inspect its details.",
      '<button class="button" data-action="export">Export CSV</button>')+
    '<div class="toolbar"><input class="input" id="table-search" aria-label="Filter products" placeholder="Search name or SKU…" value="'+esc(state.search)+'">'+
    '<select aria-label="Sort inventory" data-filter="sort">'+[["name","Product name"],["quantity","On hand"],["value","Value"],["warehouse_name","Warehouse"]]
      .map(([v,l])=>option(v,l,state.sort)).join("")+'</select><button class="button" data-action="reverse">'+(state.desc?"Descending ↓":"Ascending ↑")+'</button></div>'+
    stockTable(rows.slice(state.pageIndex*size,(state.pageIndex+1)*size))+
    '<div class="table-footer"><span>'+num(rows.length)+' locations · Page '+(state.pageIndex+1)+' of '+pagesCount+'</span><div class="controls">'+
    '<button class="button" data-action="prev" '+(state.pageIndex===0?"disabled":"")+'>Previous</button><button class="button" data-action="next" '+
    (state.pageIndex>=pagesCount-1?"disabled":"")+'>Next</button></div></div></section>';
}
function forecast() {
  const stock=filteredStock().sort((a,b)=>a.name.localeCompare(b.name)||a.warehouse_name.localeCompare(b.warehouse_name));
  const key=r=>r.id+":"+r.warehouse_id;
  if(!stock.some(r=>key(r)===state.location))state.location=stock.length?key(stock[0]):"";
  const row=stock.find(r=>key(r)===state.location),points=data.forecasts[state.location]||[];
  const select='<select aria-label="Product location" data-filter="location">'+stock.map(r=>
    option(key(r),r.sku+" · "+r.warehouse_name,state.location)).join("")+'</select>';
  const demand=points.reduce((s,p)=>s+p.demand,0);
  return heading("Intelligence","Demand forecasting","Explore recorded model forecasts for each product location.",warehouseSelect())+
    '<section class="panel">'+panelHead("Forecast","Product forecast",row?row.name:"Select a product location",select)+
    '<div class="trend-number">'+num(demand)+' units</div><p class="muted">Predicted over 30 days · '+esc(points[0]?.method||"No model")+
    '</p>'+chart(points,"demand",num)+'</section>'+(row?'<section class="panel" style="margin-top:17px">'+
    panelHead("Replenishment","Stock position","Current values from the synthetic snapshot.")+
    '<div class="detail-grid"><div><small>On hand</small><strong>'+num(row.quantity)+'</strong></div><div><small>Reorder point</small><strong>'+
    num(row.reorder_point)+'</strong></div><div><small>Lead time</small><strong>'+num(row.lead_days)+' days</strong></div><div><small>Status</small>'+
    badge(row.status)+'</div></div></section>':"");
}
function procurement() {
  const orders=data.orders.filter(o=>!state.warehouse||o.warehouse_id===state.warehouse);
  return heading("Operations","Procurement","Review purchase orders and their current status.",warehouseSelect())+
    '<section class="panel">'+panelHead("Purchasing","Purchase orders","Select an order to view its items.")+
    orderTable(orders)+'</section>';
}
function alerts() {
  const stock=filteredStock().filter(r=>r.status!=="Healthy").sort((a,b)=>a.quantity-b.quantity);
  const recorded=data.alerts.filter(a=>!state.warehouse||a.warehouse_id===state.warehouse);
  return heading("Operations","Alerts","Review stock signals and recorded demand events.",warehouseSelect())+
    '<section class="panel">'+panelHead("Stock signals","Replenishment alerts","Prioritized by available stock.")+
    stockTable(stock,true)+'</section><section class="panel" style="margin-top:17px">'+panelHead("Events","Recorded alerts")+
    (recorded.length?recorded.map(a=>'<div class="legend-row" style="padding:12px 0;border-bottom:1px solid var(--line)">'+
      '<span>'+esc(a.explanation)+'<br><small>'+esc(warehouseName(a.warehouse_id))+'</small></span><b>'+badge(a.severity)+'</b></div>').join(""):'<div class="empty">No recorded alerts.</div>')+
    '</section>';
}
function reports() {
  const stock=filteredStock(),byCategory={};
  stock.forEach(r=>{byCategory[r.category_name]=(byCategory[r.category_name]||0)+r.value;});
  return heading("Intelligence","Reports","Review inventory valuation by category and export the current selection.",warehouseSelect())+
    '<section class="panel">'+panelHead("Valuation","Category breakdown","At purchase cost.",
    '<button class="button" data-action="export">Export CSV</button>')+
    '<div class="table-wrap"><table><thead><tr><th>Category</th><th>Stock value</th><th>Share</th></tr></thead><tbody>'+
    Object.entries(byCategory).sort((a,b)=>b[1]-a[1]).map(([c,v])=>'<tr><td>'+esc(c)+'</td><td>'+money(v)+
      '</td><td>'+(v/(Object.values(byCategory).reduce((s,n)=>s+n,0)||1)*100).toFixed(1)+'%</td></tr>').join("")+
    '</tbody></table></div></section>';
}
function render() {
  if(!data)return;
  const names=Object.fromEntries(pages),page=names[state.page]?state.page:"overview";
  state.page=page; $("crumb").textContent=names[page];
  $("navigation").innerHTML='<div class="nav-label">Workspace</div>'+pages.map(([id,label],i)=>
    (i===2?'<div class="nav-label">Intelligence</div>':i===3?'<div class="nav-label">Operations</div>':"")+
    '<a class="nav-link" href="#'+id+'" '+(page===id?'aria-current="page"':"")+'>'+icon(id)+esc(label)+'</a>').join("");
  $("content").innerHTML=({overview,inventory,forecasting:forecast,procurement,reports,alerts}[page])();
  if(page==="overview")bindChart(historyPoints(),state.metric,state.metric==="value"?money:num);
  if(page==="forecasting")bindChart(data.forecasts[state.location]||[],"demand",num);
}
function openDetail(type,id) {
  let html="";
  if(type==="product") {
    const r=data.inventory.find(x=>x.inventory_id===id);
    if(!r)return;
    html='<div class="eyebrow">Product details</div><h2>'+esc(r.name)+'</h2><p class="muted">'+esc(r.sku)+' · '+esc(r.category_name)+
      '</p><div class="detail-grid">'+[["Warehouse",r.warehouse_name],["On hand",num(r.quantity)],["Unit cost",money(r.cost)],
      ["Stock value",money(r.value)],["Reorder point",num(r.reorder_point)],["Lead time",r.lead_days+" days"]]
      .map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join("")+'</div>'+badge(r.status);
  } else {
    const o=data.orders.find(x=>x.id===id);
    if(!o)return;
    html='<div class="eyebrow">Purchase order</div><h2>'+esc(o.number)+'</h2>'+badge(o.status)+
      '<div class="detail-grid">'+[["Supplier",o.supplier_name],["Warehouse",o.warehouse_name],["Expected",o.expected_date],["Total",money(o.total)]]
      .map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join("")+'</div>'+
      '<h3>Order items</h3>'+o.items.map(i=>'<p class="muted">'+esc(i.product_name)+' · '+num(i.quantity)+' units</p>').join("");
  }
  $("detail-content").innerHTML=html; $("detail").showModal();
}
function exportCSV() {
  const rows=filteredStock().filter(r=>(!state.category||r.category_name===state.category)&&
    (r.name+" "+r.sku).toLowerCase().includes(state.search.toLowerCase()));
  const quote=v=>'"'+String(v??"").replaceAll('"','""')+'"';
  const csv=[["SKU","Product","Warehouse","Category","Quantity","Unit cost","Value","Status"],
    ...rows.map(r=>[r.sku,r.name,r.warehouse_name,r.category_name,r.quantity,r.cost,r.value,r.status])]
    .map(r=>r.map(quote).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a"); a.href=url;a.download="intellistock-inventory.csv";a.click();URL.revokeObjectURL(url);
}
document.addEventListener("click",e=>{
  const b=e.target.closest("button,a");
  if(!b)return;
  if(b.dataset.product)openDetail("product",b.dataset.product);
  if(b.dataset.order)openDetail("order",b.dataset.order);
  if(b.dataset.metric){state.metric=b.dataset.metric;render();}
  if(b.dataset.action==="export")exportCSV();
  if(b.dataset.action==="reverse"){state.desc=!state.desc;state.pageIndex=0;render();}
  if(b.dataset.action==="prev"){state.pageIndex=Math.max(0,state.pageIndex-1);render();}
  if(b.dataset.action==="next"){state.pageIndex++;render();}
  if(b.matches(".nav-link,.brand"))document.body.classList.remove("nav-open");
});
document.addEventListener("change",e=>{
  const key=e.target.dataset.filter;
  if(!key)return;
  state[key]=key==="period"?Number(e.target.value):e.target.value;
  state.pageIndex=0;render();
});
document.addEventListener("input",e=>{
  if(e.target.id==="table-search"){
    const pos=e.target.selectionStart;state.search=e.target.value;state.pageIndex=0;render();
    $("table-search").focus();$("table-search").setSelectionRange(pos,pos);
  }
});
$("search-form").addEventListener("submit",e=>{
  e.preventDefault();state.search=$("search").value;state.category="";state.pageIndex=0;
  if(location.hash==="#inventory")render();else location.hash="inventory";
  $("search").blur();
});
$("menu").onclick=()=>document.body.classList.toggle("nav-open");
$("overlay").onclick=()=>document.body.classList.remove("nav-open");
$("theme").onclick=()=>{
  const theme=document.documentElement.dataset.theme==="dark"?"light":"dark";
  document.documentElement.dataset.theme=theme;localStorage.setItem("intellistock-demo-theme",theme);
};
$("alerts-button").onclick=()=>location.hash="alerts";
$("close-detail").onclick=()=>$("detail").close();
window.addEventListener("hashchange",()=>{
  state.page=location.hash.slice(1)||"overview";document.body.classList.remove("nav-open");render();window.scrollTo(0,0);
});
document.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();$("search").focus();}
  if(e.key==="Escape")document.body.classList.remove("nav-open");
});
$("search-form").querySelector("span").innerHTML=icon("search");
$("theme").innerHTML=icon("theme");
$("alerts-button").innerHTML=icon("alerts");
$("menu").innerHTML=icon("menu");
document.documentElement.dataset.theme=localStorage.getItem("intellistock-demo-theme")||"light";
state.page=location.hash.slice(1)||"overview";
fetch("data.json").then(r=>{if(!r.ok)throw Error("Snapshot unavailable");return r.json();}).then(d=>{
  data=d;render();
}).catch(()=>{$("content").innerHTML='<div class="notice">The demo snapshot could not be loaded. Please refresh the page.</div>';});
