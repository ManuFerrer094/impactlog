import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Entry } from "./metrics";
import { isValidDate, parseFrontmatter, type DocumentKind } from "./records";
import { assertWorkspaceRoot, formatLocalDate, getRootDir, resolveInside, WorkspaceError } from "./workspace";

const DATED_NAME = /^(\d{4}-\d{2}-\d{2})-(.+)\.md$/;
const CAREER_HEADING = /^## (\d{4}-\d{2}-\d{2}) - (.+?)\s*$/;

const CAREER_FILES: [DocumentKind, string][] = [
  ["contribution", "career-development/technical-contributions.md"],
  ["leadership", "career-development/leadership-reflections.md"],
  ["achievement", "career-development/achievements.md"],
];

interface MarkdownFile {
  relativePath: string;
  name: string;
  body: string;
  meta: Record<string, string | string[]>;
  createdDate: string;
}

async function listMarkdown(root: string, directory: string): Promise<MarkdownFile[]> {
  let names: string[];
  try {
    names = await readdir(resolveInside(root, directory), { recursive: true });
  } catch {
    return [];
  }

  const files = await Promise.all(
    names
      .map((name) => name.split(path.sep).join("/"))
      .filter((name) => name.endsWith(".md"))
      .map(async (name) => {
        const absolute = resolveInside(root, `${directory}/${name}`);
        const info = await stat(absolute);
        if (!info.isFile()) return null;
        const { data, body } = parseFrontmatter(await readFile(absolute, "utf8"));
        return {
          relativePath: `${directory}/${name}`,
          name: path.posix.basename(name),
          body,
          meta: data,
          createdDate: formatLocalDate(info.birthtime),
        };
      }),
  );
  return files.filter((file): file is MarkdownFile => file !== null);
}

function firstHeading(content: string): string | null {
  return /^# (.+?)\s*$/m.exec(content)?.[1] ?? null;
}

function humanize(slug: string): string {
  const text = slug.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function metaString(file: MarkdownFile, key: string): string | null {
  const value = file.meta[key];
  return typeof value === "string" && value ? value : null;
}

function metaTags(file: MarkdownFile): string[] {
  const value = file.meta.tags;
  return Array.isArray(value) ? value : typeof value === "string" && value ? [value] : [];
}

// Frontmatter is the source of truth; older files fall back to naming conventions.
function resolveDate(file: MarkdownFile, nameDate: string | null): { date: string; dateFromFile: boolean } {
  const metaDate = metaString(file, "date");
  if (metaDate && isValidDate(metaDate)) return { date: metaDate, dateFromFile: false };
  if (nameDate) return { date: nameDate, dateFromFile: false };
  return { date: file.createdDate, dateFromFile: true };
}

function baseEntry(file: MarkdownFile, kind: DocumentKind, fallbackTitle: string, nameDate: string | null): Entry {
  return {
    id: file.relativePath,
    kind,
    title: firstHeading(file.body) ?? fallbackTitle,
    ...resolveDate(file, nameDate),
    relativePath: file.relativePath,
    entryIndex: null,
    detail: null,
    group: null,
    tags: metaTags(file),
  };
}

function datedEntry(file: MarkdownFile, kind: DocumentKind): Entry {
  const match = DATED_NAME.exec(file.name);
  const nameDate = match && isValidDate(match[1]) ? match[1] : null;
  return baseEntry(file, kind, humanize(match?.[2] ?? file.name.replace(/\.md$/, "")), nameDate);
}

function journalEntry(file: MarkdownFile): Entry {
  const isMonthlyReview =
    metaString(file, "type") === "monthly-review" || DATED_NAME.exec(file.name)?.[2] === "monthly-review";
  if (!isMonthlyReview) return datedEntry(file, "journal");

  const entry = datedEntry(file, "monthlyReview");
  const period = /^\*\*Period:\*\*\s*(\d{4}-\d{2})/m.exec(file.body)?.[1] ?? entry.date.slice(0, 7);
  return { ...entry, title: `Revisión mensual · ${period}` };
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function adrEntry(file: MarkdownFile): Entry {
  const match = /^(\d{4})-(.+)\.md$/.exec(file.name);
  const rawStatus = metaString(file, "status") ?? /^\*\*Status:\*\*\s*(.+?)\s*$/m.exec(file.body)?.[1];
  const statusLabels: Record<string, string> = { proposed: "Propuesto", accepted: "Aceptado", rejected: "Rechazado", superseded: "Sustituido" };
  const status = rawStatus ? (statusLabels[rawStatus.toLowerCase()] ?? capitalize(rawStatus)) : "Desconocido";
  return {
    ...baseEntry(file, "adr", humanize(match?.[2] ?? file.name.replace(/\.md$/, "")), null),
    detail: match ? `ADR ${match[1]} · ${status}` : status,
    group: status,
  };
}

function knowledgeEntry(file: MarkdownFile): Entry {
  const segments = file.relativePath.split("/");
  const topic = segments.length > 2 ? segments[1] : "general";
  return {
    ...baseEntry(file, "knowledge", humanize(file.name.replace(/\.md$/, "")), null),
    detail: topic,
    group: topic,
  };
}

async function careerEntries(root: string): Promise<Entry[]> {
  const entries: Entry[] = [];
  for (const [kind, relativePath] of CAREER_FILES) {
    let content: string;
    try {
      content = await readFile(resolveInside(root, relativePath), "utf8");
    } catch {
      continue;
    }

    let index = 0;
    for (const line of content.split(/\r?\n/)) {
      const match = CAREER_HEADING.exec(line);
      if (!match || !isValidDate(match[1])) continue;
      entries.push({
        id: `${relativePath}#${index}`,
        kind,
        title: match[2],
        date: match[1],
        dateFromFile: false,
        relativePath,
        entryIndex: index,
        detail: null,
        group: null,
        tags: [],
      });
      index += 1;
    }
  }
  return entries;
}

export async function loadEntries(): Promise<Entry[]> {
  const root = await assertWorkspaceRoot();
  const [journal, adrs, investigations, experiments, knowledge, career] = await Promise.all([
    listMarkdown(root, "journal"),
    listMarkdown(root, "engineering-practice/adr"),
    listMarkdown(root, "engineering-practice/investigations"),
    listMarkdown(root, "engineering-practice/ai-experiments"),
    listMarkdown(root, "technical-knowledge"),
    careerEntries(root),
  ]);

  return [
    ...journal.map(journalEntry),
    ...adrs.map(adrEntry),
    ...investigations.map((file) => datedEntry(file, "investigation")),
    ...experiments.map((file) => datedEntry(file, "aiExperiment")),
    ...knowledge.map(knowledgeEntry),
    ...career,
  ].sort((a, b) => b.date.localeCompare(a.date) || a.relativePath.localeCompare(b.relativePath));
}

export interface DocumentView {
  title: string;
  markdown: string;
  absolutePath: string;
}

export interface IndexedDocument extends DocumentView {
  relativePath: string;
  entryIndex: number | null;
}

export async function loadAllDocuments(): Promise<IndexedDocument[]> {
  const entries = await loadEntries();
  const documents = await Promise.all(entries.map(async (entry) => {
    const document = await readDocument(entry.relativePath, entry.entryIndex);
    return document && { ...document, relativePath: entry.relativePath, entryIndex: entry.entryIndex };
  }));
  return documents.filter((document): document is IndexedDocument => document !== null);
}

export async function readDocument(relativePath: string, entryIndex: number | null): Promise<DocumentView | null> {
  if (!relativePath.endsWith(".md")) return null;

  const root = getRootDir();
  let absolute: string;
  let content: string;
  try {
    absolute = resolveInside(root, relativePath);
    if (!(await stat(absolute)).isFile()) return null;
    content = await readFile(absolute, "utf8");
  } catch (error) {
    if (error instanceof WorkspaceError) return null;
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }

  const lines = content.split(/\r?\n/);
  if (entryIndex === null) {
    return { title: firstHeading(content) ?? relativePath, markdown: content.trimEnd(), absolutePath: absolute };
  }

  let seen = -1;
  let start = -1;
  for (let line = 0; line < lines.length; line += 1) {
    if (CAREER_HEADING.test(lines[line]) && isValidDate(CAREER_HEADING.exec(lines[line])![1])) {
      seen += 1;
      if (seen === entryIndex) {
        start = line;
        break;
      }
    }
  }
  if (start < 0) return null;

  const nextHeading = lines.findIndex((line, index) => index > start && /^## /.test(line));
  const section = lines.slice(start, nextHeading < 0 ? undefined : nextHeading);
  return {
    title: CAREER_HEADING.exec(lines[start])![2],
    markdown: section.join("\n").trimEnd(),
    absolutePath: absolute,
  };
}
