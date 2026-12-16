import { loadEntries } from "@/lib/dashboard";
import { ReportBuilder } from "./report-builder";

export default async function ReportPage() {
  return <ReportBuilder entries={await loadEntries()} />;
}
