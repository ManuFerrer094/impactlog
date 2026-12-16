"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { commitFiles, githubConfig, GitHubError, tokenCreationUrl, validateGitHubAccess } from "@/lib/github";
import { Markdown } from "@/lib/markdown";
import { basePath } from "@/lib/publication";
import {
  DOCUMENT_KINDS,
  isInLastWeekOfMonth,
  KIND_META,
  LIMITS,
  planRecord,
  type DocumentKind,
  type RecordDraft,
  type WorkspaceSnapshot,
} from "@/lib/records";
import { PublicationProgress, type PublishedCommit } from "./publication-progress";

export function RecordWorkspace({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const [draft, setDraft] = useState<RecordDraft>({ date: snapshot.today, kind: "journal", title: "", description: "", tags: "" });
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const [token, setToken] = useState("");
  const [githubUser, setGitHubUser] = useState<string | null>(null);
  const [published, setPublished] = useState<PublishedCommit | null>(null);

  const plan = useMemo(() => planRecord(draft, snapshot), [draft, snapshot]);
  const meta = KIND_META[draft.kind];
  const isDirty = !published && Boolean(draft.title.trim() || draft.description.trim());

  useEffect(() => {
    const savedToken = sessionStorage.getItem("impactlog.github-token") ?? "";
    if (savedToken) {
      validateGitHubAccess(savedToken).then((user) => {
        setToken(savedToken);
        setGitHubUser(user);
      }).catch(() => sessionStorage.removeItem("impactlog.github-token"));
    }
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function update(changes: Partial<RecordDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function save() {
    setShowErrors(true);
    const file = plan.file;
    if (!file || !token || !privacyConfirmed) return;
    startSaving(async () => {
      setSaveError(null);
      try {
        setPublished(await commitFiles(token, [file]));
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : "No se pudo guardar el registro.");
      }
    });
  }

  if (published) {
    return (
      <PublicationProgress
        token={token}
        commit={published}
        title="Registro guardado"
        target={`${basePath}/`}
        fallbackLabel="Ir al panel"
      />
    );
  }

  return (
    <form
      className="record"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <GitHubConnection
        key={githubUser ?? `desconectado-${token}`}
        token={token}
        user={githubUser}
        onConnect={(newToken, user) => {
          sessionStorage.setItem("impactlog.github-token", newToken);
          setToken(newToken);
          setGitHubUser(user);
        }}
        onDisconnect={() => {
          sessionStorage.removeItem("impactlog.github-token");
          setToken("");
          setGitHubUser(null);
        }}
      />

      <fieldset className="document">
        <div className="record-header">
          <label className="field">
            <span>Tipo</span>
            <select value={draft.kind} onChange={(event) => update({ kind: event.target.value as DocumentKind })}>
              {DOCUMENT_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_META[kind].label}</option>)}
            </select>
          </label>
          <label className="field date-field">
            <span>Fecha</span>
            <input type="date" value={draft.date} required onChange={(event) => update({ date: event.target.value })} />
          </label>
        </div>
        <p className="muted kind-hint">{meta.hint}</p>
        {isInLastWeekOfMonth(draft.date) && draft.kind !== "monthlyReview" && (
          <p className="notice">Es la última semana del mes: considera hacer también una revisión mensual.</p>
        )}

        <label className="field">
          <span>Título</span>
          <input
            value={draft.title}
            maxLength={LIMITS.title}
            placeholder="Resumen en una frase"
            onChange={(event) => update({ title: event.target.value })}
          />
        </label>

        <div className="field">
          <div className="description-header">
            <span>Descripción</span>
            <button type="button" className="link-button" onClick={() => setPreview((value) => !value)}>
              {preview ? "Editar" : "Vista previa"}
            </button>
          </div>
          {preview ? (
            <div className="description-preview">
              {draft.description.trim() ? <Markdown source={draft.description} /> : <p className="muted">Nada que mostrar todavía.</p>}
            </div>
          ) : (
            <>
              <textarea
                aria-label="Descripción"
                rows={12}
                value={draft.description}
                placeholder="Qué pasó, qué hiciste y qué resultado o aprendizaje te llevas."
                onChange={(event) => update({ description: event.target.value })}
              />
              <small>Puedes usar Markdown: **negrita**, listas con «-», enlaces…</small>
            </>
          )}
        </div>

        {meta.frontmatterType && (
          <label className="field">
            <span>Etiquetas</span>
            <small>Opcionales y separadas por comas (por ejemplo: angular, nx, rendimiento).</small>
            <input value={draft.tags} maxLength={LIMITS.tagsInput} onChange={(event) => update({ tags: event.target.value })} />
          </label>
        )}
      </fieldset>

      {showErrors && plan.errors.length > 0 && (
        <ul className="errors" role="alert">
          {plan.errors.map((error) => <li key={error}>{error}</li>)}
        </ul>
      )}
      {saveError && <p className="errors" role="alert">{saveError}</p>}

      <label className="privacy">
        <input type="checkbox" checked={privacyConfirmed} onChange={(event) => setPrivacyConfirmed(event.target.checked)} />
        Entiendo que este registro se publicará en un repositorio y una web accesibles para cualquiera. Confirmo que
        está anonimizado y no contiene información confidencial, credenciales, código privado, datos de clientes ni
        detalles internos de la empresa.
      </label>

      <div className="actions">
        <button type="submit" className="primary" disabled={!githubUser || !privacyConfirmed || isSaving}>
          {isSaving ? "Guardando…" : "Guardar registro"}
        </button>
      </div>
    </form>
  );
}

function GitHubConnection({ token, user, onConnect, onDisconnect }: {
  token: string;
  user: string | null;
  onConnect: (token: string, user: string) => void;
  onDisconnect: () => void;
}) {
  const [draftToken, setDraftToken] = useState(token);
  const [error, setError] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();
  if (user) return (
    <section className="github-connection success">
      <span>Conectado a GitHub como <strong>{user}</strong>.</span>
      <button type="button" onClick={onDisconnect}>Desconectar</button>
    </section>
  );
  const tokenUrl = tokenCreationUrl;
  return (
    <section className="github-connection panel">
      <h2>Conectar el fork</h2>
      <p className="muted">Crea un token de acceso de alcance fino limitado a <strong>{githubConfig.owner}/{githubConfig.repository}</strong>, con permiso <strong>Contents: Read and write</strong>. Solo se conservará durante esta sesión.</p>
      <p><a href={tokenUrl} target="_blank" rel="noreferrer">Crear token en GitHub</a></p>
      <label className="field"><span>Token</span><input type="password" autoComplete="off" value={draftToken} onChange={(event) => setDraftToken(event.target.value)} /></label>
      {error && <p className="errors" role="alert">{error}</p>}
      <button type="button" disabled={!draftToken || checking} onClick={() => startChecking(async () => {
        setError(null);
        try { onConnect(draftToken.trim(), await validateGitHubAccess(draftToken.trim())); }
        catch (reason) { setError(reason instanceof GitHubError ? reason.message : "No se pudo validar el token."); }
      })}>{checking ? "Comprobando…" : "Conectar"}</button>
    </section>
  );
}
