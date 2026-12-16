import { loadWorkspace, WorkspaceError } from "@/lib/workspace";
import type { WorkspaceSnapshot } from "@/lib/records";
import { RecordWorkspace } from "../record-workspace";

export default async function NewRecordPage() {
  let snapshot: WorkspaceSnapshot;
  try {
    snapshot = await loadWorkspace();
  } catch (error) {
    const message = error instanceof WorkspaceError ? error.message : "No se pudieron leer las plantillas de ImpactLog.";
    return <p className="errors" role="alert">{message}</p>;
  }
  return (
    <>
      <h1>Nuevo registro</h1>
      <p className="muted">Documenta solo lo que merezca la pena: aprendizajes, decisiones, investigaciones o evidencias reales.</p>
      <p className="public-warning">Todo lo que guardes se publicará en tu repositorio y en tu web. Anonimiza siempre la información profesional.</p>
      <RecordWorkspace snapshot={snapshot} />
    </>
  );
}
