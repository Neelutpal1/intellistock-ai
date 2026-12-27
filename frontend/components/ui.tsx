"use client";
import { useEffect, type ReactNode } from "react";
import { X, AlertCircle, LoaderCircle } from "lucide-react";

export function Badge({children, tone="neutral"}: {children: ReactNode; tone?: string}) {
  return <span className={"badge badge-" + tone}><i />{children}</span>;
}
export function statusTone(status: string) {
  if (["Healthy","Received","Approved","Ordered","Low"].includes(status)) return "green";
  if (["Low stock","Pending Approval","Partially Received","Medium"].includes(status)) return "amber";
  if (["Out of stock","Rejected","High","Critical"].includes(status)) return "red";
  return "neutral";
}
export function Modal({title, children, close, wide=false}: {title: string; children: ReactNode; close:()=>void; wide?:boolean}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget) close();}}>
    <section className={"modal " + (wide?"modal-wide":"")} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="Close"><X size={19}/></button></div>
      {children}
    </section>
  </div>;
}
export function State({error, loading, empty}: {error?:string; loading?:boolean; empty?:string}) {
  if (error) return <div className="state error"><AlertCircle size={18}/>{error}</div>;
  if (loading) return <div className="state"><LoaderCircle className="spin" size={18}/>Loading workspace…</div>;
  if (empty) return <div className="state">{empty}</div>;
  return null;
}
export function PageHeading({title, subtitle, children}: {title:string; subtitle:string; children?:ReactNode}) {
  return <div className="page-heading"><div><div className="eyebrow"><span/> WORKSPACE</div><h1>{title}</h1><p>{subtitle}</p></div><div className="heading-actions">{children}</div></div>;
}
export function Field({label, children}: {label:string; children:ReactNode}) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

