import { Suspense } from "react";
import { loadAllDocuments } from "@/lib/dashboard";
import { DocumentViewer } from "./viewer";

export default async function DocumentPage() {
  return <Suspense fallback={<p className="muted">Cargando documento…</p>}><DocumentViewer documents={await loadAllDocuments()} /></Suspense>;
}
