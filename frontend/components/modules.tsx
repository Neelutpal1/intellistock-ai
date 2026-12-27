"use client";
import Link from "next/link";
import { InventoryPage, MovementPage } from "./inventory";
import { DirectoryPage, ProcurementPage, AlertsPage } from "./operations";
import { ForecastPage, ReportsPage, AssistantPage } from "./intelligence";
import { ProductDetailPage } from "./product-detail";
import SyncPage from "./sync-page";
export default function ModulePage({path}:{path:string}) {
  if (path.startsWith("/inventory/")) return <ProductDetailPage id={path.split("/")[2]}/>;
  switch(path) {
    case "/inventory": return <InventoryPage/>;
    case "/movements": return <MovementPage/>;
    case "/warehouses": return <DirectoryPage kind="warehouses"/>;
    case "/suppliers": return <DirectoryPage kind="suppliers"/>;
    case "/procurement": return <ProcurementPage/>;
    case "/alerts": return <AlertsPage/>;
    case "/sync": return <SyncPage/>;
    case "/forecasting": return <ForecastPage/>;
    case "/reports": return <ReportsPage/>;
    case "/assistant": return <AssistantPage/>;
    default: return <div className="state">Page not found. <Link href="/">Return to overview</Link></div>;
  }
}

