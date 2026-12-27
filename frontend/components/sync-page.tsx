"use client";
import { useEffect, useState } from "react";
import { CloudUpload, Trash2, RefreshCw } from "lucide-react";
import { getQueue, subscribeOffline, discardMovement, syncMovements, type QueuedMovement } from "@/lib/offline";
import { useData, useWorkspace } from "@/lib/workspace";
import type { Product } from "@/lib/api";
import { Badge, PageHeading, State } from "./ui";

export default function SyncPage() {
  const [queue,setQueue]=useState<QueuedMovement[]>([]), [online,setOnline]=useState(true), [busy,setBusy]=useState(false);
  const {data:products=[]}=useData<Product[]>("/products");
  const {warehouses,refresh,notify}=useWorkspace();
  useEffect(()=>{
    const update=()=>{setQueue(getQueue());setOnline(navigator.onLine);};
    update();const unsubscribe=subscribeOffline(update);
    window.addEventListener("online",update);window.addEventListener("offline",update);
    return ()=>{unsubscribe();window.removeEventListener("online",update);window.removeEventListener("offline",update);};
  },[]);
  async function sync() {
    setBusy(true);
    try{if(await syncMovements()){refresh();notify("Queued movements synchronized");}}
    finally{setBusy(false);}
  }
  function discard(id:string) {
    if(window.confirm("Discard this queued movement? It has not been applied to the server.")) {
      discardMovement(id);notify("Queued movement discarded");
    }
  }
  return <>
    <PageHeading title="Synchronization" subtitle="Review movements recorded offline and synchronize them when connected.">
      <button className="btn primary" disabled={!online||busy||!queue.some(q=>q.state==="pending")} onClick={sync}><RefreshCw size={16}/>{busy?"Synchronizing…":"Sync now"}</button>
    </PageHeading>
    <section className="panel"><div className="panel-header"><div><div className="section-kicker">LOCAL QUEUE</div><h2>Stock movements</h2>
      <p>Changes synchronize while the workspace is open. Conflicts require review.</p></div><CloudUpload size={20}/></div>
      {!queue.length&&<State empty="The queue is empty."/>}
      {queue.map(q=><div className="alert-row" key={q.client_ref}><div>
        <strong>{products.find(p=>p.id===q.product_id)?.name||"Product"}</strong>
        <p>{warehouses.find(w=>w.id===q.warehouse_id)?.name||"Warehouse"} · {q.kind.replaceAll("_"," ")} · {q.quantity} units</p>
        <small>{q.reason}</small>{q.message&&<p className="negative">{q.message} Discard and record it again after reviewing stock.</p>}
      </div><Badge tone={q.state==="conflict"?"red":"amber"}>{q.state==="conflict"?"Conflict":"Pending"}</Badge>
        <button className="icon-button" aria-label="Discard queued movement" onClick={()=>discard(q.client_ref)}><Trash2 size={16}/></button></div>)}
    </section>
  </>;
}

