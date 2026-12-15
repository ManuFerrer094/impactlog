import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readDocument } from "@/lib/dashboard";

export default function DocumentPage({ searchParams }: PageProps<"/document">) {
  return (
    <Suspense fallback={<p className="muted">Cargando documento…</p>}>
      <DocumentContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DocumentContent({ searchParams }: Pick<PageProps<"/document">, "searchParams">) {
  const { path, entry } = await searchParams;
  if (typeof path !== "string") notFound();

  const entryIndex = typeof entry === "string" && /^\d+$/.test(entry) ? Number(entry) : null;
  const document = await readDocument(path, entryIndex);
  if (!document) notFound();

  return (
    <article className="document-view">
      <Link href="/" className="back">
        ← Volver al panel
      </Link>
      <h1>{document.title}</h1>
      <div className="document-meta">
        <code>{path}</code>
        <a href={`vscode://file/${document.absolutePath.replace(/\\/g, "/")}`}>Abrir en VS Code</a>
      </div>
      <pre className="markdown">{document.markdown}</pre>
    </article>
  );
}
