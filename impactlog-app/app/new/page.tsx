import { Suspense } from "react";
import { connection } from "next/server";
import { loadWorkspace, WorkspaceError } from "@/lib/workspace";
import type { WorkspaceSnapshot } from "@/lib/records";
import { RecordWorkspace } from "../record-workspace";

export default function NewRecordPage() {
  return (
    <>
      <h1>Nuevo registro</h1>
      <p className="muted">Documenta solo lo que merezca la pena: aprendizajes, decisiones, investigaciones o evidencias reales.</p>
      <Suspense fallback={<p className="muted">Cargando plantillas…</p>}>
        <Workspace />
      </Suspense>
    </>
  );
}

async function Workspace() {
  await connection();

  let snapshot: WorkspaceSnapshot;
  try {
    snapshot = await loadWorkspace();
  } catch (error) {
    const message =
      error instanceof WorkspaceError ? error.message : "No se pudieron leer las plantillas de engineering-growth.";
    return (
      <p className="errors" role="alert">
        {message}
      </p>
    );
  }

  return <RecordWorkspace snapshot={snapshot} />;
}
