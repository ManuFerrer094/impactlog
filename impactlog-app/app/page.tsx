import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { loadEntries } from "@/lib/dashboard";
import { computeMetrics, dayOfWeek, type Entry, type Metrics, type WeekActivity } from "@/lib/metrics";
import { DOCUMENT_KINDS, KIND_META, type DocumentKind } from "@/lib/records";
import { formatLocalDate, WorkspaceError } from "@/lib/workspace";

const dayFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

function asDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="muted">Cargando panel…</p>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const { type, tag } = await searchParams;
  const filter =
    typeof type === "string" && (DOCUMENT_KINDS as readonly string[]).includes(type) ? (type as DocumentKind) : null;
  const tagFilter = typeof tag === "string" && tag ? tag : null;

  let entries: Entry[];
  try {
    entries = await loadEntries();
  } catch (error) {
    const message =
      error instanceof WorkspaceError ? error.message : "No se pudieron leer los registros de engineering-growth.";
    return (
      <p className="errors" role="alert">
        {message}
      </p>
    );
  }

  const today = formatLocalDate(new Date());
  const metrics = computeMetrics(entries, today);
  const visible = entries.filter(
    (entry) => (!filter || entry.kind === filter) && (!tagFilter || entry.tags.includes(tagFilter)),
  );

  return (
    <div className="dashboard">
      <WeekStatus metrics={metrics} isFriday={dayOfWeek(today) === 5} />

      <section className="kpis" aria-label="Indicadores">
        <Kpi label="Registros" value={metrics.total} hint="documentos en total" />
        <Kpi label="Este mes" value={metrics.thisMonth} hint={monthFormat.format(asDate(today))} />
        <Kpi
          label="Racha semanal"
          value={metrics.weekStreak}
          hint={metrics.weekStreak === 1 ? "semana seguida" : "semanas seguidas"}
        />
        <Kpi
          label={`Semanas activas ${today.slice(0, 4)}`}
          value={`${metrics.weeksActiveThisYear}/${metrics.weeksElapsedThisYear}`}
          hint="semanas con algún registro"
        />
        <Kpi
          label="Último registro"
          value={
            metrics.daysSinceLast === null
              ? "—"
              : metrics.daysSinceLast === 0
                ? "Hoy"
                : `Hace ${metrics.daysSinceLast} d`
          }
          hint={metrics.lastEntryDate ? fullDateFormat.format(asDate(metrics.lastEntryDate)) : "sin registros"}
        />
      </section>

      <section className="panel">
        <h2>Actividad · últimas {metrics.activity.length} semanas</h2>
        <Heatmap activity={metrics.activity} />
      </section>

      <div className="panel-grid">
        <section className="panel">
          <h2>Por tipo</h2>
          <Bars
            items={DOCUMENT_KINDS.map((kind) => [KIND_META[kind].label, metrics.byKind[kind]] as [string, number])}
          />
        </section>
        <section className="panel">
          <h2>ADR por estado</h2>
          {metrics.adrStatuses.length ? <Bars items={metrics.adrStatuses} /> : <p className="muted">Sin ADR todavía.</p>}
          <h2 className="spaced">Knowledge por tema</h2>
          {metrics.knowledgeTopics.length ? (
            <Bars items={metrics.knowledgeTopics} />
          ) : (
            <p className="muted">Sin notas de conocimiento todavía.</p>
          )}
          <h2 className="spaced">Etiquetas más usadas</h2>
          {metrics.tags.length ? (
            <nav className="filters" aria-label="Filtrar por etiqueta">
              {metrics.tags.map(([name, count]) => (
                <Link
                  key={name}
                  href={`/?tag=${encodeURIComponent(name)}`}
                  className={tagFilter === name ? "chip active" : "chip"}
                >
                  #{name} <span>{count}</span>
                </Link>
              ))}
            </nav>
          ) : (
            <p className="muted">Sin etiquetas todavía.</p>
          )}
        </section>
      </div>

      <section className="panel">
        <h2>Registros</h2>
        <nav className="filters" aria-label="Filtrar por tipo">
          <Link href="/" className={filter || tagFilter ? "chip" : "chip active"}>
            Todos <span>{metrics.total}</span>
          </Link>
          {tagFilter && (
            <Link href="/" className="chip active">
              #{tagFilter} ✕
            </Link>
          )}
          {DOCUMENT_KINDS.filter((kind) => metrics.byKind[kind] > 0).map((kind) => (
            <Link key={kind} href={`/?type=${kind}`} className={filter === kind ? "chip active" : "chip"}>
              {KIND_META[kind].label} <span>{metrics.byKind[kind]}</span>
            </Link>
          ))}
        </nav>
        <EntryList entries={visible} />
      </section>
    </div>
  );
}

function WeekStatus({ metrics, isFriday }: { metrics: Metrics; isFriday: boolean }) {
  if (metrics.thisWeek > 0) {
    return (
      <p className="week-status done">
        Esta semana ya tienes {metrics.thisWeek} {metrics.thisWeek === 1 ? "registro" : "registros"}.
      </p>
    );
  }
  return (
    <p className={isFriday ? "week-status due" : "week-status"}>
      {isFriday ? "Es viernes y aún no hay registros esta semana. " : "Aún no hay registros esta semana. "}
      <Link href="/new">Crear nuevo registro</Link>
    </p>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      <span className="kpi-hint">{hint}</span>
    </div>
  );
}

function activityLevel(count: number): number {
  if (count === 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

function Heatmap({ activity }: { activity: WeekActivity[] }) {
  return (
    <div className="heatmap" role="list">
      {activity.map((week) => {
        const label = `Semana del ${dayFormat.format(asDate(week.weekStart))}: ${week.count} ${
          week.count === 1 ? "registro" : "registros"
        }`;
        return (
          <span
            key={week.weekStart}
            role="listitem"
            className={`cell level-${activityLevel(week.count)}`}
            title={label}
            aria-label={label}
          />
        );
      })}
    </div>
  );
}

function Bars({ items }: { items: [string, number][] }) {
  const max = Math.max(1, ...items.map(([, count]) => count));
  return (
    <ul className="bars">
      {items.map(([label, count]) => (
        <li key={label}>
          <span className="bar-label">{label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${(count / max) * 100}%` }} />
          </span>
          <span className="bar-count">{count}</span>
        </li>
      ))}
    </ul>
  );
}

function documentHref(entry: Entry): string {
  const params = new URLSearchParams({ path: entry.relativePath });
  if (entry.entryIndex !== null) params.set("entry", String(entry.entryIndex));
  return `/document?${params}`;
}

function EntryList({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) {
    return (
      <p className="muted">
        Aún no hay registros. <Link href="/new">Crea el primero</Link>.
      </p>
    );
  }

  const months = new Map<string, Entry[]>();
  for (const entry of entries) {
    const month = entry.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), entry]);
  }

  return (
    <div className="entry-months">
      {[...months].map(([month, monthEntries]) => (
        <section key={month}>
          <h3>{monthFormat.format(asDate(`${month}-01`))}</h3>
          <ul className="entries">
            {monthEntries.map((entry) => (
              <li key={entry.id}>
                <time
                  dateTime={entry.date}
                  title={entry.dateFromFile ? "Fecha de creación del archivo" : undefined}
                >
                  {dayFormat.format(asDate(entry.date))}
                </time>
                <span className={`kind kind-${entry.kind}`}>{KIND_META[entry.kind].label}</span>
                <Link href={documentHref(entry)} className="entry-title">
                  {entry.title}
                </Link>
                {(entry.detail || entry.tags.length > 0) && (
                  <span className="muted entry-detail">
                    {[entry.detail, ...entry.tags.map((name) => `#${name}`)].filter(Boolean).join(" · ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
