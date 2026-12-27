"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Boxes, Warehouse as WarehouseIcon, Truck, ChartNoAxesCombined, Sparkles, FileBarChart,
  ClipboardList, ArrowLeftRight, Bell, PanelLeftClose, PanelLeftOpen, Search, Moon, Sun, Menu, X, Layers3,
  CheckCircle2, WifiOff, CloudUpload } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api, type Alert, type Category, type Warehouse } from "@/lib/api";
import { WorkspaceContext, useData } from "@/lib/workspace";
import { useAlertPreferences } from "@/lib/alert-preferences";
import { cacheWorkspace, getQueue, subscribeOffline, syncMovements } from "@/lib/offline";
import Dashboard from "./dashboard";
import ModulePage from "./modules";

const groups: {label:string; links: {label:string; href:string; icon:LucideIcon}[]}[] = [
  {label:"Workspace", links:[
    {label:"Overview",href:"/",icon:LayoutDashboard},{label:"Inventory",href:"/inventory",icon:Boxes},
    {label:"Warehouses",href:"/warehouses",icon:WarehouseIcon},{label:"Suppliers",href:"/suppliers",icon:Truck}]},
  {label:"Intelligence",links:[
    {label:"Forecasting",href:"/forecasting",icon:ChartNoAxesCombined},{label:"AI assistant",href:"/assistant",icon:Sparkles},
    {label:"Reports",href:"/reports",icon:FileBarChart}]},
  {label:"Operations",links:[
    {label:"Procurement",href:"/procurement",icon:ClipboardList},{label:"Stock movements",href:"/movements",icon:ArrowLeftRight},
    {label:"Alerts",href:"/alerts",icon:Bell},{label:"Synchronization",href:"/sync",icon:CloudUpload}]}
];
function BrandMark() {
  return <svg className="brand-mark" viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="12" fill="#39c6b1"/>
    <path d="M8 26 17 21v12l-9 5z" fill="#10374a"/><path d="m19 17 9-5v17l-9 5z" fill="#10374a"/>
    <path d="m30 10 7-4v17l-7 4z" fill="#e0fff1"/></svg>;
}
function HeaderAlerts() {
  const {data} = useData<Alert[]>("/alerts");
  const preferences=useAlertPreferences();
  const count = data?.filter(x=>!x.read && preferences[x.kind]!==false).length || 0;
  return <Link href="/alerts" className="icon-button notification" aria-label={"Alerts, " + count + " unread"}>
    <Bell size={19}/>{count>0 && <i/>}</Link>;
}
export default function Workspace() {
  const path = usePathname(), router = useRouter();
  const [collapsed,setCollapsed] = useState(false), [mobile,setMobile] = useState(false);
  const [dark,setDark] = useState(false), [query,setQuery] = useState("");
  const [revision,setRevision] = useState(0), [warehouses,setWarehouses] = useState<Warehouse[]>([]);
  const [categories,setCategories] = useState<Category[]>([]), [toast,setToast] = useState("");
  const [online,setOnline] = useState(true);
  const [queued,setQueued] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const refresh = useCallback(()=>setRevision(n=>n+1), []);
  const notify = useCallback((message:string)=>setToast(message), []);
  useEffect(()=>{
    const update=()=>setQueued(getQueue().length);
    update();
    return subscribeOffline(update);
  },[]);
  useEffect(()=>{
    if(!navigator.onLine)return;
    void cacheWorkspace();
  },[revision]);
  useEffect(()=>{
    const sync=async()=>{if(await syncMovements())refresh();};
    const reconnect=()=>{refresh();void sync();};
    window.addEventListener("online",reconnect);
    const timer=window.setInterval(sync,30000);
    void sync();
    return ()=>{window.removeEventListener("online",reconnect);clearInterval(timer);};
  },[refresh]);
  useEffect(()=>{
    const saved = localStorage.getItem("intellistock-theme") === "dark";
    setDark(saved); document.documentElement.dataset.theme = saved?"dark":"light";
    setCollapsed(localStorage.getItem("intellistock-sidebar")==="collapsed");
    setOnline(navigator.onLine);
    const on = ()=>setOnline(navigator.onLine);
    window.addEventListener("online",on); window.addEventListener("offline",on);
    if ("serviceWorker" in navigator && process.env.NODE_ENV==="production") navigator.serviceWorker.register("/sw.js").catch(()=>{});
    return ()=>{window.removeEventListener("online",on); window.removeEventListener("offline",on);};
  },[]);
  useEffect(()=>{
    const handler = (e: KeyboardEvent)=>{
      if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="k") {e.preventDefault(); search.current?.focus();}
      if (e.key==="Escape") setMobile(false);
    };
    window.addEventListener("keydown",handler);
    return ()=>window.removeEventListener("keydown",handler);
  },[]);
  useEffect(()=>{setMobile(false);},[path]);
  useEffect(()=>{
    let last: string | null = null, alive = true;
    const poll = async ()=>{
      try {
        const r = await api<{revision:string|null}>("/revision");
        if (!alive) return;
        const key = JSON.stringify(r.revision);
        if (last!==null && last!==key) refresh();
        last = key;
      } catch {}
    };
    void poll(); const timer = window.setInterval(poll,12000);
    return ()=>{alive=false; window.clearInterval(timer);};
  },[refresh]);
  useEffect(()=>{
    api<Warehouse[]>("/warehouses").then(setWarehouses).catch(()=>{});
    api<Category[]>("/categories").then(setCategories).catch(()=>{});
  },[revision]);
  useEffect(()=>{if (!toast) return; const t=window.setTimeout(()=>setToast(""),3500); return ()=>clearTimeout(t);},[toast]);
  function theme() {
    const next=!dark; setDark(next); document.documentElement.dataset.theme=next?"dark":"light";
    localStorage.setItem("intellistock-theme",next?"dark":"light");
  }
  function toggle() {
    if (window.innerWidth<900) setMobile(v=>!v);
    else {setCollapsed(v=>{localStorage.setItem("intellistock-sidebar",v?"open":"collapsed"); return !v;});}
  }
  function submit(e:FormEvent) {
    e.preventDefault();
    if(query.trim()) {router.push("/inventory?q="+encodeURIComponent(query.trim())); setQuery(""); search.current?.blur();}
  }
  const activePath = path.startsWith("/inventory/")?"/inventory":path;
  const current = groups.flatMap(g=>g.links).find(l=>l.href===activePath);
  return <WorkspaceContext.Provider value={{revision,refresh,notify,warehouses,categories}}>
    <div className={"app-shell " + (collapsed?"is-collapsed ":"") + (mobile?"mobile-open":"")}>
      {mobile && <button className="drawer-scrim" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="IntelliStock home"><BrandMark/><span className="brand-name">IntelliStock <b>AI</b><small>Inventory intelligence</small></span></Link>
        <button className="mobile-close icon-button" onClick={()=>setMobile(false)} aria-label="Close navigation"><X size={20}/></button>
        <nav className="side-nav">{groups.map(group=><div className="nav-group" key={group.label}>
          <div className="nav-label">{group.label}</div>
          {group.links.map(({label,href,icon:Icon})=><Link key={href} href={href} title={collapsed?label:undefined}
            className={"nav-link " + (activePath===href?"active":"")} aria-current={activePath===href?"page":undefined}>
            <Icon size={19} strokeWidth={1.8}/><span>{label}{href==="/sync"&&queued>0?" ("+queued+")":""}</span>{activePath===href && <i/>}
          </Link>)}
        </div>)}</nav>
        <div className="side-footer"><div className="workspace-icon"><Layers3 size={19}/></div>
          <div className="workspace-label"><strong>Operations workspace</strong><small>Shared inventory</small></div></div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="top-left"><button className="icon-button" onClick={toggle} aria-label="Toggle navigation">
            <span className="desktop-toggle">{collapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</span><Menu className="mobile-toggle" size={21}/>
          </button><div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{current?.label || "Overview"}</strong></div></div>
          <div className="top-right"><form className="global-search" onSubmit={submit}><button className="search-trigger" type="button" aria-label="Focus inventory search" onClick={()=>search.current?.focus()}><Search size={17}/></button>
            <input ref={search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search inventory…" aria-label="Search inventory"/><kbd>⌘ K</kbd></form>
            <span className="top-divider"/><button className="icon-button" onClick={theme} aria-label={dark?"Use light mode":"Use dark mode"}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
            <HeaderAlerts/><div className="avatar" title="Operations workspace">IS</div></div>
        </header>
        {!online && <div className="offline"><WifiOff size={16}/> Offline. Stock movements can be queued. <Link href="/sync">View queue</Link></div>}
        {online && queued>0 && <div className="offline"><CloudUpload size={16}/>{queued} movement(s) awaiting review or sync. <Link href="/sync">View queue</Link></div>}
        <main className="main-content">{path==="/"?<Dashboard/>:<ModulePage path={path}/>}</main>
      </div>
      {toast && <div className="toast" role="status"><CheckCircle2 size={18}/>{toast}</div>}
    </div>
  </WorkspaceContext.Provider>;
}

