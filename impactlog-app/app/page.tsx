import { Suspense } from "react";
import { DashboardClient } from "./dashboard-client";
import { loadEntries } from "@/lib/dashboard";
import { formatLocalDate, WorkspaceError } from "@/lib/workspace";

export default async function Home() {
  let entries;
  try {
    entries = await loadEntries();
  } catch (error) {
    const message = error instanceof WorkspaceError ? error.message : "No se pudieron leer los registros de ImpactLog.";
    return <p className="errors" role="alert">{message}</p>;
  }
  return <Suspense fallback={<p className="muted">Cargando panel…</p>}><DashboardClient entries={entries} today={formatLocalDate(new Date())} /></Suspense>;
}
