"use client";

import { useMemo, useState } from "react";
import { Markdown, readableDocument } from "@/lib/markdown";
import { KIND_META } from "@/lib/records";
import type { Entry } from "@/lib/metrics";

export type ReportEntry = Entry & { markdown: string };

const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });
const GROUPS = [
  { title: "Logros e impacto", kinds: ["achievement"] },
  { title: "Contribuciones técnicas", kinds: ["contribution"] },
  { title: "Decisiones e investigaciones", kinds: ["adr", "investigation", "aiExperiment"] },
  { title: "Aprendizaje y crecimiento", kinds: ["knowledge", "journal", "monthlyReview"] },
  { title: "Colaboración y liderazgo", kinds: ["leadership"] },
] as const;

function iso(date: Date) { return date.toISOString().slice(0, 10); }
function displayDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "fecha sin definir" : dateFormat.format(date);
}
function startForPreset(preset: string, end: string): string {
  const date = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return end;
  const months = preset === "month" ? 1 : preset === "quarter" ? 3 : preset === "semester" ? 6 : 12;
  date.setUTCMonth(date.getUTCMonth() - months);
  date.setUTCDate(date.getUTCDate() + 1);
  return iso(date);
}

export function ReportBuilder({ entries }: { entries: ReportEntry[] }) {
  const maxDate = entries[0]?.date ?? iso(new Date());
  const [end, setEnd] = useState(maxDate);
  const [start, setStart] = useState(startForPreset("quarter", maxDate));
  const visible = useMemo(() => entries.filter((entry) => entry.date >= start && entry.date <= end), [entries, start, end]);
  const activeWeeks = new Set(visible.map((entry) => {
    const date = new Date(`${entry.date}T00:00:00Z`); date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7)); return iso(date);
  })).size;
  const tags = [...new Set(visible.flatMap((entry) => entry.tags))];
  return (
    <div className="report-page">
      <section className="report-controls panel no-print">
        <h1>Generar informe</h1>
        <p className="muted">Selecciona un periodo. El informe utiliza solo evidencias existentes y no inventa métricas ni resultados.</p>
        <div className="preset-actions">
          {[["month", "Último mes"], ["quarter", "Trimestre"], ["semester", "Semestre"], ["year", "Año"]].map(([value, label]) =>
            <button type="button" key={value} onClick={() => setStart(startForPreset(value, end))}>{label}</button>)}
        </div>
        <div className="date-range">
          <label className="field"><span>Desde</span><input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field"><span>Hasta</span><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <button className="primary" type="button" onClick={() => window.print()}>Imprimir / Guardar como PDF</button>
      </section>
      <article className="report">
        <header className="report-header"><p className="eyebrow">ImpactLog · Informe profesional</p><h1>Resumen de crecimiento e impacto</h1><p>{displayDate(start)} — {displayDate(end)}</p></header>
        <section><h2>Resumen ejecutivo</h2>{visible.length ? <p>Durante el periodo se documentaron <strong>{visible.length} evidencias</strong> en <strong>{activeWeeks} semanas activas</strong>. El informe agrupa decisiones, contribuciones, aprendizajes y resultados verificables para facilitar una conversación de review técnica.</p> : <p>No hay evidencias registradas en este periodo.</p>}</section>
        <section className="report-metrics"><div><strong>{visible.length}</strong><span>Evidencias</span></div><div><strong>{activeWeeks}</strong><span>Semanas activas</span></div><div><strong>{tags.length}</strong><span>Áreas trabajadas</span></div></section>
        {GROUPS.map((group) => {
          const items = visible.filter((entry) => (group.kinds as readonly string[]).includes(entry.kind));
          if (!items.length) return null;
          return <section key={group.title}><h2>{group.title}</h2><ul className="evidence-list">{items.map((entry) => (
            <li key={entry.id}>
              <div className="evidence-header"><strong>{entry.title}</strong><small>{KIND_META[entry.kind].label} · {displayDate(entry.date)}{entry.detail ? ` · ${entry.detail}` : ""}</small></div>
              <Markdown source={readableDocument(entry.markdown).text} />
            </li>
          ))}</ul></section>;
        })}
        <section><h2>Áreas trabajadas</h2>{tags.length ? <p>{tags.map((tag) => `#${tag}`).join(" · ")}</p> : <p>No hay etiquetas en las evidencias del periodo.</p>}</section>
        <footer>Generado el {dateFormat.format(new Date())} a partir de evidencias versionadas en ImpactLog.</footer>
      </article>
    </div>
  );
}
