"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { api, type Category, type Warehouse } from "./api";

type WorkspaceState = { revision: number; refresh: () => void; notify: (message: string) => void; warehouses: Warehouse[]; categories: Category[] };
export const WorkspaceContext = createContext<WorkspaceState>({revision:0, refresh:()=>{}, notify:()=>{}, warehouses:[], categories:[]});
export function useWorkspace() { return useContext(WorkspaceContext); }
export function useData<T>(path: string | null) {
  const {revision} = useWorkspace();
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!!path);
  useEffect(() => {
    if (!path) { setLoading(false); setData(undefined); return; }
    let active = true;
    setLoading(true);
    setError("");
    api<T>(path).then(result => { if (active) setData(result); })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, revision]);
  return {data, error, loading};
}

