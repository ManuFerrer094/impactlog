import { appendFile, mkdir, readdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import { EOL } from "node:os";
import path from "node:path";
import type { DocumentKind, PlannedFile, SectionDefinition, WorkspaceSnapshot } from "./records";

export class WorkspaceError extends Error {}

const TEMPLATE_FILES: Partial<Record<DocumentKind, string>> = {
  journal: "templates/journal-entry.md",
  monthlyReview: "templates/monthly-review.md",
  adr: "templates/adr.md",
  investigation: "templates/technical-investigation.md",
  aiExperiment: "templates/ai-experiment.md",
  leadership: "templates/leadership-reflection.md",
};

const RECORD_FORMAT_FILES: Partial<Record<DocumentKind, string>> = {
  contribution: "career-development/technical-contributions.md",
  achievement: "career-development/achievements.md",
};

// Git does not track empty folders, so the base topics are listed here as well as read from disk.
const DEFAULT_TOPICS = ["angular", "frontend-architecture", "software-design", "testing", "typescript"];

async function readdirOrEmpty(target: string) {
  try {
    return await readdir(target, { withFileTypes: true });
  } catch {
    return [];
  }
}

const KNOWLEDGE_SECTIONS: SectionDefinition[] = [
  {
    heading: "Contenido",
    hint: "Explica el concepto con tus palabras: cómo funciona, cuándo usarlo, sus limitaciones y referencias.",
  },
];

export function getRootDir(): string {
  // The knowledge base lives outside the app and is never bundled or deployed.
  return path.resolve(
    /*turbopackIgnore: true*/ process.env.ENGINEERING_GROWTH_DIR ?? path.join(process.cwd(), "..", "engineering-growth"),
  );
}

export function parseTemplateSections(markdown: string): SectionDefinition[] {
  const sections: SectionDefinition[] = [];
  let current: SectionDefinition | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = { heading: heading[1], hint: "" };
      sections.push(current);
    } else if (/^#\s/.test(line)) {
      current = null;
    } else if (current && line.trim()) {
      current.hint = current.hint ? `${current.hint} ${line.trim()}` : line.trim();
    }
  }

  return sections;
}

export function parseRecordFormat(markdown: string): SectionDefinition[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => /^## (?:Record format|Formato del registro)\s*$/.test(line));
  if (start < 0) return [];

  const sections: SectionDefinition[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const field = /^- \*\*(.+?):\*\*\s*(.*)$/.exec(line);
    if (field) sections.push({ heading: field[1], hint: field[2] });
  }
  return sections;
}

export function resolveInside(root: string, relativePath: string): string {
  const absolute = path.resolve(root, ...relativePath.split("/"));
  if (!absolute.startsWith(root + path.sep)) {
    throw new WorkspaceError(`Ruta fuera de engineering-growth: ${relativePath}`);
  }
  return absolute;
}

async function exists(target: string): Promise<boolean> {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

async function readSections(
  root: string,
  relativePath: string,
  parser: (markdown: string) => SectionDefinition[],
): Promise<SectionDefinition[]> {
  const sections = parser(await readFile(resolveInside(root, relativePath), "utf8"));
  if (sections.length === 0) throw new WorkspaceError(`No se encontraron secciones en ${relativePath}.`);
  return sections;
}

export function formatLocalDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export async function assertWorkspaceRoot(): Promise<string> {
  const root = getRootDir();
  if (!(await exists(path.join(root, "README.md")))) {
    throw new WorkspaceError(
      `No se encontró engineering-growth en ${root}. Define ENGINEERING_GROWTH_DIR con la ruta correcta.`,
    );
  }
  return root;
}

export async function loadWorkspace(): Promise<WorkspaceSnapshot> {
  const root = await assertWorkspaceRoot();
  const sections = { knowledge: KNOWLEDGE_SECTIONS } as Record<DocumentKind, SectionDefinition[]>;
  await Promise.all([
    ...Object.entries(TEMPLATE_FILES).map(async ([kind, file]) => {
      sections[kind as DocumentKind] = await readSections(root, file, parseTemplateSections);
    }),
    ...Object.entries(RECORD_FORMAT_FILES).map(async ([kind, file]) => {
      sections[kind as DocumentKind] = await readSections(root, file, parseRecordFormat);
    }),
  ]);

  const topicEntries = await readdirOrEmpty(resolveInside(root, "technical-knowledge"));
  const adrEntries = await readdirOrEmpty(resolveInside(root, "engineering-practice/adr"));
  const adrNumbers = adrEntries
    .map((entry) => /^(\d{4})-.+\.md$/.exec(entry.name)?.[1])
    .filter((value): value is string => Boolean(value))
    .map(Number);

  return {
    today: formatLocalDate(new Date()),
    nextAdrNumber: Math.max(0, ...adrNumbers) + 1,
    topics: [
      ...new Set([
        ...DEFAULT_TOPICS,
        ...topicEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
      ]),
    ].sort(),
    sections,
  };
}

function withEol(content: string, eol: string): string {
  return content.replace(/\n/g, eol);
}

export async function writePlan(files: PlannedFile[]): Promise<void> {
  const root = getRootDir();
  const targets = files.map((file) => ({ file, absolute: resolveInside(root, file.relativePath) }));

  for (const { file, absolute } of targets) {
    const found = await exists(absolute);
    if (file.mode === "create" && found) throw new WorkspaceError(`Ya existe ${file.relativePath}.`);
    if (file.mode === "append" && !found) throw new WorkspaceError(`No existe ${file.relativePath}.`);
  }

  const createdFiles: string[] = [];
  const createdDirectories: string[] = [];
  const originals = new Map<string, string>();

  try {
    for (const { file, absolute } of targets) {
      if (file.mode === "create") {
        const createdDirectory = await mkdir(path.dirname(absolute), { recursive: true });
        if (createdDirectory) createdDirectories.push(createdDirectory);
        await writeFile(absolute, withEol(file.content, EOL), { encoding: "utf8", flag: "wx" });
        createdFiles.push(absolute);
      } else {
        const current = await readFile(absolute, "utf8");
        if (!originals.has(absolute)) originals.set(absolute, current);
        const eol = current.includes("\r\n") ? "\r\n" : "\n";
        const separator = current.endsWith("\n") ? eol : eol + eol;
        await appendFile(absolute, separator + withEol(file.content, eol), "utf8");
      }
    }
  } catch (error) {
    await Promise.allSettled(createdFiles.map((file) => unlink(file)));
    await Promise.allSettled(
      [...originals].map(([file, content]) => writeFile(file, content, "utf8")),
    );
    for (const directory of createdDirectories.reverse()) {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
    }
    throw error;
  }
}
