"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { IndexedDocument } from "@/lib/dashboard";
import { githubConfig, GitHubError, mutateDocument, tokenCreationUrl, validateGitHubAccess } from "@/lib/github";
import { Markdown } from "@/lib/markdown";
import { basePath } from "@/lib/publication";
import { ADR_STATUS_LABELS, parseFrontmatter, type AdrStatus } from "@/lib/records";
import { PublicationProgress, type PublishedCommit } from "../publication-progress";

const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });

export function DocumentViewer({ documents }: { documents: IndexedDocument[] }) {
  const params = useSearchParams();
  const path = params.get("path");
  const rawEntry = params.get("entry");
  const entryIndex = rawEntry && /^\d+$/.test(rawEntry) ? Number(rawEntry) : null;
  const document = documents.find((item) => item.relativePath === path && item.entryIndex === entryIndex);
  if (!document) return <p className="errors">No se ha encontrado el documento solicitado.</p>;
  return <EditableDocument key={`${document.relativePath}#${document.entryIndex ?? "documento"}`} document={document} />;
}

const CAREER_TITLE = /^## \d{4}-\d{2}-\d{2} - .+(?:\n|$)/;
const DOCUMENT_TITLE = /^# .+(?:\n|$)/;

function readableParts(markdown: string) {
  const { data, body } = parseFrontmatter(markdown.replace(/\r\n?/g, "\n"));
  const date = typeof data.date === "string" ? data.date : /^## (\d{4}-\d{2}-\d{2}) - /.exec(body)?.[1] ?? null;
  const tags = Array.isArray(data.tags) ? data.tags : typeof data.tags === "string" && data.tags ? [data.tags] : [];
  const status = typeof data.status === "string" ? data.status.toLowerCase() : null;
  // The page already shows the title as <h1>, so drop the first heading from the body.
  const text = body.trimStart().replace(CAREER_TITLE, "").replace(DOCUMENT_TITLE, "");
  return { date, tags, status, text };
}

function documentUrl(document: IndexedDocument): string {
  const params = new URLSearchParams({ path: document.relativePath });
  if (document.entryIndex !== null) params.set("entry", String(document.entryIndex));
  return `${basePath}/document/?${params}`;
}

function EditableDocument({ document }: { document: IndexedDocument }) {
  const [content, setContent] = useState(document.markdown);
  const [draft, setDraft] = useState(document.markdown);
  const [editing, setEditing] = useState(false);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState<{ commit: PublishedCommit; deleted: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const parts = readableParts(content);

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
      try {
        const commit = await mutateDocument(token, document.relativePath, document.entryIndex, content, replacement);
        if (replacement !== null) setContent(replacement.trim());
        setPublished({ commit, deleted: replacement === null });
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "No se pudo modificar el documento.");
      }
    });
  }

  if (published) return (
    <PublicationProgress
      token={token}
      commit={published.commit}
      title={published.deleted ? "Registro eliminado" : "Cambios guardados"}
      target={published.deleted ? `${basePath}/` : documentUrl(document)}
      fallbackLabel={published.deleted ? "Ir al panel" : "Ver el registro"}
    />
  );

  return (
    <article className="document-view">
      <Link href="/" className="back">← Volver al panel</Link>
      <h1>{document.title}</h1>
      <div className="document-meta">
        {parts.date && <time dateTime={parts.date}>{dateFormat.format(new Date(`${parts.date}T00:00:00Z`))}</time>}
        {parts.status && <span className="kind">{ADR_STATUS_LABELS[parts.status as AdrStatus] ?? parts.status}</span>}
        {parts.tags.map((tag) => <Link key={tag} href={`/?tag=${encodeURIComponent(tag)}`} className="chip">#{tag}</Link>)}
      </div>

      {error && <p className="errors" role="alert">{error}</p>}

      {editing ? (
        <label className="field document-editor">
          <span>Contenido Markdown</span>
          <textarea value={draft} rows={24} onChange={(event) => setDraft(event.target.value)} />
        </label>
      ) : <div className="document-body"><Markdown source={parts.text} /></div>}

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

      <p className="public-warning">Editar o eliminar creará un commit público en tu fork.</p>
      {!user && <DocumentConnection onConnect={(newToken, login) => {
        sessionStorage.setItem("impactlog.github-token", newToken);
        setToken(newToken);
        setUser(login);
      }} />}
      <p className="muted document-path"><code>{document.relativePath}</code></p>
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
      <p><a href={tokenCreationUrl} target="_blank" rel="noreferrer">Crear token en GitHub</a></p>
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
