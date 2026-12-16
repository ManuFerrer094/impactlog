"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { IndexedDocument } from "@/lib/dashboard";

export function DocumentViewer({ documents }: { documents: IndexedDocument[] }) {
  const params = useSearchParams();
  const path = params.get("path");
  const rawEntry = params.get("entry");
  const entryIndex = rawEntry && /^\d+$/.test(rawEntry) ? Number(rawEntry) : null;
  const document = documents.find((item) => item.relativePath === path && item.entryIndex === entryIndex);
  if (!document) return <p className="errors">No se ha encontrado el documento solicitado.</p>;
  return (
    <article className="document-view">
      <Link href="/" className="back">← Volver al panel</Link>
      <h1>{document.title}</h1>
      <div className="document-meta"><code>{document.relativePath}</code></div>
      <pre className="markdown">{document.markdown}</pre>
    </article>
  );
}
