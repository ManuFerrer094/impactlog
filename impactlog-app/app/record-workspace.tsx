"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveRecord } from "./actions";
import {
  ADR_STATUSES,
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
        status: "Proposed",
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
  const nextId = useRef(1);
  const snapshotRef = useRef(snapshot);
  const resetOnHide = useRef(false);

  const plan = useMemo(() => (draft ? planRecord(draft, snapshot) : null), [draft, snapshot]);
  const isDirty = hasContent(draft);

  useEffect(() => {
    snapshotRef.current = snapshot;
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
      status: "Proposed",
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
    if (!draft) return;
    startSaving(async () => {
      const response = await saveRecord({ ...draft, privacyConfirmed });
      setResult(response);
      if (response.ok) {
        resetOnHide.current = true;
        setDraft(null);
      }
    });
  }

  if (!draft || !plan) {
    return (
      <section className="start">
        {result?.ok && <SavedFiles files={result.files} />}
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
  const canSave = plan.errors.length === 0 && privacyConfirmed && !isSaving;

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
        Confirmo que el registro está generalizado y no contiene información confidencial, código privado, datos
        de clientes ni detalles internos de la empresa.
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
          <span>Title</span>
          <input
            id={fieldId("title")}
            value={document.title}
            maxLength={120}
            placeholder="Descriptive title in English"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>
      )}

      {document.kind === "adr" && (
        <label className="field" htmlFor={fieldId("status")}>
          <span>Status</span>
          <select
            id={fieldId("status")}
            value={document.status}
            onChange={(event) => onChange({ status: event.target.value as AdrStatus })}
          >
            {ADR_STATUSES.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
      )}

      {document.kind === "knowledge" && (
        <label className="field" htmlFor={fieldId("topic")}>
          <span>Topic</span>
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
          <span>Tags</span>
          <small>Optional, comma-separated (for example: angular, nx, performance).</small>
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

function SavedFiles({ files }: { files: { relativePath: string; mode: "create" | "append" }[] }) {
  return (
    <div className="success" role="status">
      <strong>Registro guardado.</strong>
      <ul>
        {files.map((file, index) => (
          <li key={`${file.relativePath}-${index}`}>
            <span className={`badge ${file.mode}`}>{file.mode === "create" ? "Creado" : "Añadido"}</span>
            <Link href={`/document?${new URLSearchParams({ path: file.relativePath })}`}>
              <code>{file.relativePath}</code>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
