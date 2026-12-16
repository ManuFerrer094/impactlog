import { DOCUMENT_KINDS, type DocumentKind } from "./records";

export interface Entry {
  id: string;
  kind: DocumentKind;
  title: string;
  date: string;
  dateFromFile: boolean;
  relativePath: string;
  entryIndex: number | null;
  detail: string | null;
  group: string | null;
  tags: string[];
}

export interface WeekActivity {
  weekStart: string;
  count: number;
}

export interface Metrics {
  total: number;
  thisMonth: number;
  thisWeek: number;
  weekStreak: number;
  weeksActiveThisYear: number;
  weeksElapsedThisYear: number;
  lastEntryDate: string | null;
  daysSinceLast: number | null;
  byKind: Record<DocumentKind, number>;
  adrStatuses: [string, number][];
  knowledgeTopics: [string, number][];
  tags: [string, number][];
  activity: WeekActivity[];
}

const DAY_MS = 86_400_000;

function toUtc(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function dayOfWeek(date: string): number {
  return new Date(toUtc(date)).getUTCDay();
}

export function weekStart(date: string): string {
  return addDays(date, -((dayOfWeek(date) + 6) % 7));
}

function increment(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function sortedCounts(map: Map<string, number>): [string, number][] {
  return [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function computeMetrics(entries: Entry[], today: string, activityWeeks = 26): Metrics {
  const byKind = Object.fromEntries(DOCUMENT_KINDS.map((kind) => [kind, 0])) as Record<DocumentKind, number>;
  const weekCounts = new Map<string, number>();
  const adrStatuses = new Map<string, number>();
  const knowledgeTopics = new Map<string, number>();
  const tags = new Map<string, number>();
  const currentMonth = today.slice(0, 7);
  let thisMonth = 0;
  let lastEntryDate: string | null = null;

  for (const entry of entries) {
    byKind[entry.kind] += 1;
    increment(weekCounts, weekStart(entry.date));
    if (entry.date.startsWith(currentMonth)) thisMonth += 1;
    if (entry.date <= today && (!lastEntryDate || entry.date > lastEntryDate)) lastEntryDate = entry.date;
    if (entry.kind === "adr") increment(adrStatuses, entry.group ?? "Desconocido");
    if (entry.kind === "knowledge") increment(knowledgeTopics, entry.group ?? "general");
    for (const tag of entry.tags) increment(tags, tag);
  }

  const currentWeek = weekStart(today);
  let cursor = weekCounts.has(currentWeek) ? currentWeek : addDays(currentWeek, -7);
  let weekStreak = 0;
  while (weekCounts.has(cursor)) {
    weekStreak += 1;
    cursor = addDays(cursor, -7);
  }

  const firstWeekOfYear = weekStart(`${today.slice(0, 4)}-01-01`);
  const weeksActiveThisYear = [...weekCounts.keys()].filter(
    (week) => week >= firstWeekOfYear && week <= currentWeek,
  ).length;

  const activity = Array.from({ length: activityWeeks }, (_, index) => {
    const start = addDays(currentWeek, -7 * (activityWeeks - 1 - index));
    return { weekStart: start, count: weekCounts.get(start) ?? 0 };
  });

  return {
    total: entries.length,
    thisMonth,
    thisWeek: weekCounts.get(currentWeek) ?? 0,
    weekStreak,
    weeksActiveThisYear,
    weeksElapsedThisYear: daysBetween(firstWeekOfYear, currentWeek) / 7 + 1,
    lastEntryDate,
    daysSinceLast: lastEntryDate ? daysBetween(lastEntryDate, today) : null,
    byKind,
    adrStatuses: sortedCounts(adrStatuses),
    knowledgeTopics: sortedCounts(knowledgeTopics),
    tags: sortedCounts(tags).slice(0, 10),
    activity,
  };
}
