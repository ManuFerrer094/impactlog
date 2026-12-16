import { loadAllDocuments, loadEntries } from "@/lib/dashboard";
import { ReportBuilder } from "./report-builder";

export default async function ReportPage() {
  const [entries, documents] = await Promise.all([loadEntries(), loadAllDocuments()]);
  const markdownById = new Map(documents.map((document) => [`${document.relativePath}#${document.entryIndex}`, document.markdown]));
  return (
    <ReportBuilder
      entries={entries.map((entry) => ({ ...entry, markdown: markdownById.get(`${entry.relativePath}#${entry.entryIndex}`) ?? "" }))}
    />
  );
}
