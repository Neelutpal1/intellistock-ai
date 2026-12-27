"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api, send } from "@/lib/api";
import { alertKinds } from "@/lib/alert-preferences";
import { Field, Modal } from "./ui";

type Settings = {email:boolean; push:boolean; kinds:string[]; minimum:string; email_configured:boolean; push_configured:boolean};
export default function NotificationDelivery({close,onSaved}:{close:()=>void;onSaved:()=>void}) {
  const [settings,setSettings]=useState<Settings|null>(null), [error,setError]=useState(""), [busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;api<Settings>("/notification-settings").then(s=>{if(active)setSettings(s);})
    .catch(e=>{if(active)setError(e.message);});return ()=>{active=false;};},[]);
  async function save(e:FormEvent) {
    e.preventDefault();if(!settings)return;setBusy(true);setError("");
    try {await send("/notification-settings",settings,"PUT");onSaved();close();}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <Modal title="Workspace delivery" close={close}><form onSubmit={save}>
    <p className="modal-copy">Scheduled delivery applies to new matching alerts for the configured workspace recipients.</p>
    {settings&&<>
      {(["email","push"] as const).map(channel=><label className="preference-row" key={channel}>
        <span>{channel==="email"?"Email":"Mobile push"} {!settings[(channel+"_configured") as "email_configured"|"push_configured"]&&<small> · Provider not configured</small>}</span>
        <input type="checkbox" disabled={!settings[(channel+"_configured") as "email_configured"|"push_configured"]} checked={settings[channel]}
          onChange={e=>setSettings({...settings,[channel]:e.target.checked})}/></label>)}
      <div className="form-subhead">Alert categories</div>
      {alertKinds.map(kind=><label className="preference-row" key={kind}><span>{kind}</span><input type="checkbox"
        checked={settings.kinds.includes(kind)} onChange={e=>setSettings({...settings,kinds:e.target.checked?[...settings.kinds,kind]:settings.kinds.filter(k=>k!==kind)})}/></label>)}
      <Field label="Minimum priority"><select value={settings.minimum} onChange={e=>setSettings({...settings,minimum:e.target.value})}>
        {["Medium","High","Critical"].map(level=><option key={level}>{level}</option>)}</select></Field>
    </>}
    {error&&<div className="form-error">{error}</div>}
    <div className="modal-actions"><button type="button" className="btn secondary" onClick={close}>Cancel</button>
      <button className="btn primary" disabled={!settings||busy}>Save delivery</button></div>
  </form></Modal>;
}
