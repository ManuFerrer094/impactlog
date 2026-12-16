"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { commitFiles, githubConfig, GitHubError, validateGitHubAccess } from "@/lib/github";
import {
  ADR_STATUSES,
  ADR_STATUS_LABELS,
  DOCUMENT_KINDS,
  isInLastWeekOfMonth,
  KIND_META,
  planRecord,
  type AdrStatus,
  type DocumentDraft,
  type DocumentKind,
  type PlannedFile,
  type RecordDraft,
  type SaveResult,
  type WorkspaceSnapshot,
} from "@/lib/records";

function hasContent(draft: RecordDraft | null): boolean {
  return Boolean(
    draft?.documents.some(
      (document) => document.title.trim() || Object.values(document.sections).some((body) => body.trim()),
    ),
  );
}

function initialDraft(snapshot: WorkspaceSnapshot): RecordDraft {
  return {
    date: snapshot.today,
    documents: [
      {
        id: "document-0",
        kind: "journal",
        title: "",
        status: "proposed",
        topic: snapshot.topics[0] ?? "",
        tags: "",
        sections: {},
      },
    ],
  };
}

export function RecordWorkspace({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const [draft, setDraft] = useState<RecordDraft | null>(() => initialDraft(snapshot));
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [isSaving, startSaving] = useTransition();
  const [token, setToken] = useState("");
  const [githubUser, setGitHubUser] = useState<string | null>(null);
  const [commitUrl, setCommitUrl] = useState<string | null>(null);
  const nextId = useRef(1);
  const snapshotRef = useRef(snapshot);
  const resetOnHide = useRef(false);

  const plan = useMemo(() => (draft ? planRecord(draft, snapshot) : null), [draft, snapshot]);
  const isDirty = hasContent(draft);

  useEffect(() => {
    snapshotRef.current = snapshot;
    const savedToken = sessionStorage.getItem("impactlog.github-token") ?? "";
    if (savedToken) {
      validateGitHubAccess(savedToken).then((user) => {
        setToken(savedToken);
        setGitHubUser(user);
      }).catch(() => sessionStorage.removeItem("impactlog.github-token"));
    }
  }, [snapshot]);

  // Next.js keeps visited pages mounted but hidden; start fresh after a saved record.
  useLayoutEffect(() => {
    return () => {
      if (!resetOnHide.current) return;
      resetOnHide.current = false;
      setResult(null);
      setPrivacyConfirmed(false);
      setDraft(initialDraft(snapshotRef.current));
    };
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function createDocument(kind: DocumentKind): DocumentDraft {
    const id = `document-${nextId.current}`;
    nextId.current += 1;
    return {
      id,
      kind,
      title: "",
      status: "proposed",
      topic: snapshot.topics[0] ?? "",
      tags: "",
      sections: {},
    };
  }

  function startRecord() {
    resetOnHide.current = false;
    setResult(null);
    setPrivacyConfirmed(false);
    setDraft({ date: snapshot.today, documents: [createDocument("journal")] });
  }

  function discardRecord() {
    if (isDirty && !window.confirm("¿Descartar este registro? Se perderá lo que has escrito.")) return;
    setResult(null);
    setPrivacyConfirmed(false);
    setDraft(initialDraft(snapshot));
  }

  function updateDocument(id: string, changes: Partial<DocumentDraft>) {
    setDraft((current) =>
      current && {
        ...current,
        documents: current.documents.map((document) =>
          document.id === id ? { ...document, ...changes } : document,
        ),
      },
    );
  }

  function updateSection(id: string, heading: string, body: string) {
    setDraft((current) =>
      current && {
        ...current,
        documents: current.documents.map((document) =>
          document.id === id
            ? { ...document, sections: { ...document.sections, [heading]: body } }
            : document,
        ),
      },
    );
  }

  function addDocument(kind: DocumentKind) {
    setDraft((current) => current && { ...current, documents: [...current.documents, createDocument(kind)] });
  }

  function removeDocument(id: string) {
    setDraft(
      (current) =>
        current && { ...current, documents: current.documents.filter((document) => document.id !== id) },
    );
  }

  function save() {
    if (!draft || !token || !plan) return;
    const files = plan.files;
    startSaving(async () => {
      try {
        const commit = await commitFiles(token, files);
        const response: SaveResult = { ok: true, files: files.map(({ relativePath, mode }) => ({ relativePath, mode })) };
        setResult(response);
        setCommitUrl(commit.url);
        resetOnHide.current = true;
        setDraft(null);
      } catch (error) {
        setResult({ ok: false, errors: [error instanceof Error ? error.message : "No se pudo guardar el registro."] });
      }
    });
  }

  if (!draft || !plan) {
    return (
      <section className="start">
        {result?.ok && <SavedFiles files={result.files} commitUrl={commitUrl} />}
        <div className="actions start-actions">
          <button type="button" onClick={startRecord}>
            Otro registro
          </button>
          <Link href="/" className="button primary">
            Ver panel
          </Link>
        </div>
      </section>
    );
  }

  const filesByDocument = new Map<string, PlannedFile>(plan.files.map((file) => [file.documentId, file]));
  const hasMonthlyReview = draft.documents.some((document) => document.kind === "monthlyReview");
  const canSave = plan.errors.length === 0 && privacyConfirmed && Boolean(githubUser) && !isSaving;

  return (
    <form
      className="record"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) save();
      }}
    >
      <div className="record-header">
        <label className="field date-field">
          <span>Fecha del registro</span>
          <input
            type="date"
            value={draft.date}
            required
            onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          />
        </label>
        {isInLastWeekOfMonth(draft.date) && !hasMonthlyReview && (
          <p className="notice">Es la última semana del mes: considera añadir una revisión mensual.</p>
        )}
      </div>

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

      {draft.documents.map((document) => (
        <DocumentCard
          key={document.id}
          document={document}
          snapshot={snapshot}
          plannedFile={filesByDocument.get(document.id)}
          onChange={(changes) => updateDocument(document.id, changes)}
          onSectionChange={(heading, body) => updateSection(document.id, heading, body)}
          onRemove={() => removeDocument(document.id)}
        />
      ))}

      <fieldset className="add-documents">
        <legend>Añadir al registro</legend>
        {DOCUMENT_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={KIND_META[kind].singleton && draft.documents.some((document) => document.kind === kind)}
            onClick={() => addDocument(kind)}
          >
            + {KIND_META[kind].label}
          </button>
        ))}
      </fieldset>

      <section className="preview" aria-live="polite">
        <h2>Vista previa</h2>
        {plan.errors.length > 0 && (
          <ul className="errors">
            {plan.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        {plan.files.map((file) => (
          <details key={file.documentId}>
            <summary>
              <span className={`badge ${file.mode}`}>{file.mode === "create" ? "Crear" : "Añadir"}</span>
              <code>{file.relativePath}</code>
            </summary>
            <pre>{file.content}</pre>
          </details>
        ))}
      </section>

      {result && !result.ok && (
        <ul className="errors" role="alert">
          {result.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}

      <label className="privacy">
        <input
          type="checkbox"
          checked={privacyConfirmed}
          onChange={(event) => setPrivacyConfirmed(event.target.checked)}
        />
        Entiendo que este registro se publicará en un repositorio y una web accesibles para cualquiera. Confirmo que
        está anonimizado y no contiene información confidencial, credenciales, código privado, datos de clientes ni
        detalles internos de la empresa.
      </label>

      <div className="actions">
        <button type="button" onClick={discardRecord} disabled={isSaving}>
          Descartar
        </button>
        <button type="submit" className="primary" disabled={!canSave}>
          {isSaving ? "Guardando…" : "Guardar registro"}
        </button>
      </div>
    </form>
  );
}

interface DocumentCardProps {
  document: DocumentDraft;
  snapshot: WorkspaceSnapshot;
  plannedFile: PlannedFile | undefined;
  onChange: (changes: Partial<DocumentDraft>) => void;
  onSectionChange: (heading: string, body: string) => void;
  onRemove: () => void;
}

function DocumentCard({ document, snapshot, plannedFile, onChange, onSectionChange, onRemove }: DocumentCardProps) {
  const meta = KIND_META[document.kind];
  const fieldId = (name: string) => `${document.id}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <fieldset className="document">
      <legend>{meta.label}</legend>
      <div className="document-header">
        <code className="destination">{plannedFile?.relativePath ?? meta.destination}</code>
        <button type="button" className="link" onClick={onRemove}>
          Quitar
        </button>
      </div>

      {meta.requiresTitle && (
        <label className="field" htmlFor={fieldId("title")}>
          <span>Título</span>
          <input
            id={fieldId("title")}
            value={document.title}
            maxLength={120}
            placeholder="Título descriptivo"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>
      )}

      {document.kind === "adr" && (
        <label className="field" htmlFor={fieldId("status")}>
          <span>Estado</span>
          <select
            id={fieldId("status")}
            value={document.status}
            onChange={(event) => onChange({ status: event.target.value as AdrStatus })}
          >
            {ADR_STATUSES.map((status) => (
              <option key={status} value={status}>{ADR_STATUS_LABELS[status]}</option>
            ))}
          </select>
        </label>
      )}

      {document.kind === "knowledge" && (
        <label className="field" htmlFor={fieldId("topic")}>
          <span>Tema</span>
          <select
            id={fieldId("topic")}
            value={document.topic}
            onChange={(event) => onChange({ topic: event.target.value })}
          >
            {snapshot.topics.map((topic) => (
              <option key={topic}>{topic}</option>
            ))}
          </select>
        </label>
      )}

      {meta.frontmatterType && (
        <label className="field" htmlFor={fieldId("tags")}>
          <span>Etiquetas</span>
          <small>Opcionales y separadas por comas (por ejemplo: angular, nx, rendimiento).</small>
          <input
            id={fieldId("tags")}
            value={document.tags}
            maxLength={300}
            onChange={(event) => onChange({ tags: event.target.value })}
          />
        </label>
      )}

      {snapshot.sections[document.kind].map((section) => (
        <label key={section.heading} className="field" htmlFor={fieldId(section.heading)}>
          <span>{section.heading}</span>
          <small>{section.hint}</small>
          <textarea
            id={fieldId(section.heading)}
            rows={document.kind === "knowledge" ? 8 : 3}
            value={document.sections[section.heading] ?? ""}
            onChange={(event) => onSectionChange(section.heading, event.target.value)}
          />
        </label>
      ))}
    </fieldset>
  );
}

function SavedFiles({ files, commitUrl }: { files: { relativePath: string; mode: "create" | "append" }[]; commitUrl: string | null }) {
  return (
    <div className="success" role="status">
      <strong>Registro guardado.</strong>
      {commitUrl && <p><a href={commitUrl} target="_blank" rel="noreferrer">Ver el commit en GitHub</a>. La web se actualizará en unos minutos.</p>}
      <ul>
        {files.map((file, index) => (
          <li key={`${file.relativePath}-${index}`}>
            <span className={`badge ${file.mode}`}>{file.mode === "create" ? "Creado" : "Añadido"}</span>
            <code>{file.relativePath}</code>
          </li>
        ))}
      </ul>
    </div>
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
  const tokenUrl = `https://github.com/settings/personal-access-tokens/new?name=ImpactLog&description=Escritura%20desde%20ImpactLog`;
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
