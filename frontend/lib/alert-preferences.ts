"use client";
import { useSyncExternalStore } from "react";

export const alertKinds = ["Stock level","Consumption","Stock event","Approval","Delivery"] as const;
type Preferences = Record<string,boolean>;
const defaults:Preferences = Object.fromEntries(alertKinds.map(k=>[k,true]));
const key = "intellistock-alert-preferences";
let cached:Preferences = defaults;
function read() {
  if(typeof window==="undefined") return defaults;
  try {
    const raw=localStorage.getItem(key);
    if(!raw) return defaults;
    const parsed=JSON.parse(raw) as Preferences;
    if(JSON.stringify(cached)!==JSON.stringify({...defaults,...parsed})) cached={...defaults,...parsed};
    return cached;
  } catch { return defaults; }
}
function subscribe(fn:()=>void) {
  window.addEventListener("storage",fn);window.addEventListener("alert-preferences",fn);
  return ()=>{window.removeEventListener("storage",fn);window.removeEventListener("alert-preferences",fn);};
}
export function saveAlertPreferences(value:Preferences) {
  localStorage.setItem(key,JSON.stringify(value));
  window.dispatchEvent(new Event("alert-preferences"));
}
export function useAlertPreferences() {
  return useSyncExternalStore(subscribe,read,()=>defaults);
}

