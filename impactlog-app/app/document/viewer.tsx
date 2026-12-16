"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { IndexedDocument } from "@/lib/dashboard";
import { githubConfig, GitHubError, mutateDocument, validateGitHubAccess } from "@/lib/github";

export function DocumentViewer({ documents }: { documents: IndexedDocument[] }) {
  const params = useSearchParams();
  const path = params.get("path");
  const rawEntry = params.get("entry");
  const entryIndex = rawEntry && /^\d+$/.test(rawEntry) ? Number(rawEntry) : null;
  const document = documents.find((item) => item.relativePath === path && item.entryIndex === entryIndex);
  if (!document) return <p className="errors">No se ha encontrado el documento solicitado.</p>;
  return <EditableDocument key={`${document.relativePath}#${document.entryIndex ?? "documento"}`} document={document} />;
}

function EditableDocument({ document }: { document: IndexedDocument }) {
  const [content, setContent] = useState(document.markdown);
  const [draft, setDraft] = useState(document.markdown);
  const [editing, setEditing] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [commitUrl, setCommitUrl] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const savedToken = sessionStorage.getItem("impactlog.github-token") ?? "";
    if (!savedToken) return;
    validateGitHubAccess(savedToken).then((login) => {
      setToken(savedToken);
      setUser(login);
    }).catch(() => sessionStorage.removeItem("impactlog.github-token"));
  }, []);

  function runMutation(replacement: string | null) {
    if (!token || !user) return;
    startTransition(async () => {
      setError(null);
      setCommitUrl(null);
      try {
        const commit = await mutateDocument(token, document.relativePath, document.entryIndex, content, replacement);
        setCommitUrl(commit.url);
        if (replacement === null) {
          setDeleted(true);
        } else {
          setContent(replacement.trim());
          setDraft(replacement.trim());
          setEditing(false);
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "No se pudo modificar el documento.");
      }
    });
  }

  if (deleted) return (
    <section className="success document-result">
      <strong>Registro eliminado.</strong>
      <p>La web se actualizará en unos minutos.</p>
      {commitUrl && <a href={commitUrl} target="_blank" rel="noreferrer">Ver el commit en GitHub</a>}
      <p><Link href="/">Volver al panel</Link></p>
    </section>
  );

  return (
    <article className="document-view">
      <Link href="/" className="back">← Volver al panel</Link>
      <h1>{document.title}</h1>
      <div className="document-meta"><code>{document.relativePath}</code></div>

      <p className="public-warning">Editar o eliminar creará un commit público en tu fork.</p>
      {!user && <DocumentConnection onConnect={(newToken, login) => {
        sessionStorage.setItem("impactlog.github-token", newToken);
        setToken(newToken);
        setUser(login);
      }} />}

      {commitUrl && <div className="success" role="status">Cambio guardado. <a href={commitUrl} target="_blank" rel="noreferrer">Ver commit</a>. La web se actualizará en unos minutos.</div>}
      {error && <p className="errors" role="alert">{error}</p>}

      {editing ? (
        <label className="field document-editor">
          <span>Contenido Markdown</span>
          <textarea value={draft} rows={24} onChange={(event) => setDraft(event.target.value)} />
        </label>
      ) : <pre className="markdown">{content}</pre>}

      <div className="actions document-actions">
        {editing ? <>
          <button type="button" disabled={pending} onClick={() => { setDraft(content); setEditing(false); }}>Cancelar</button>
          <button type="button" className="primary" disabled={pending || !draft.trim() || !user} onClick={() => runMutation(draft)}>{pending ? "Guardando…" : "Guardar cambios"}</button>
        </> : <>
          <button type="button" disabled={pending || !user} onClick={() => setEditing(true)}>Editar</button>
          <button type="button" className="danger" disabled={pending || !user} onClick={() => {
            if (window.confirm("¿Eliminar este registro? El cambio quedará guardado en el historial de GitHub.")) runMutation(null);
          }}>{pending ? "Eliminando…" : "Eliminar"}</button>
        </>}
      </div>
    </article>
  );
}

function DocumentConnection({ onConnect }: { onConnect: (token: string, user: string) => void }) {
  const [draftToken, setDraftToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();
  return (
    <section className="github-connection panel">
      <h2>Conectar para modificar</h2>
      <p className="muted">Usa un token limitado a <strong>{githubConfig.owner}/{githubConfig.repository}</strong> con permiso <strong>Contents: Read and write</strong>.</p>
      <p><a href="https://github.com/settings/personal-access-tokens/new?name=ImpactLog" target="_blank" rel="noreferrer">Crear token en GitHub</a></p>
      <label className="field"><span>Token</span><input type="password" autoComplete="off" value={draftToken} onChange={(event) => setDraftToken(event.target.value)} /></label>
      {error && <p className="errors">{error}</p>}
      <button type="button" disabled={!draftToken.trim() || checking} onClick={() => startChecking(async () => {
        setError(null);
        try { onConnect(draftToken.trim(), await validateGitHubAccess(draftToken.trim())); }
        catch (reason) { setError(reason instanceof GitHubError ? reason.message : "No se pudo validar el token."); }
      })}>{checking ? "Comprobando…" : "Conectar"}</button>
    </section>
  );
}
